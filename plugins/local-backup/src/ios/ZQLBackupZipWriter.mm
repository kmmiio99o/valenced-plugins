#import "ZQLBackupZipWriter.h"

#import "ZQLBackupArchive.h"

#include <errno.h>
#include <fcntl.h>
#include <string.h>
#include <time.h>
#include <unistd.h>

static void ZQLPut16(uint8_t *bytes, uint16_t value) {
    bytes[0] = (uint8_t)(value & 0xFF);
    bytes[1] = (uint8_t)((value >> 8) & 0xFF);
}

static void ZQLPut32(uint8_t *bytes, uint32_t value) {
    bytes[0] = (uint8_t)(value & 0xFF);
    bytes[1] = (uint8_t)((value >> 8) & 0xFF);
    bytes[2] = (uint8_t)((value >> 16) & 0xFF);
    bytes[3] = (uint8_t)((value >> 24) & 0xFF);
}

uint32_t ZQLCrc32Update(uint32_t crc, const void *bytes, NSUInteger length) {
    static uint32_t table[256];
    static dispatch_once_t once;
    dispatch_once(&once, ^{
        for (uint32_t index = 0; index < 256; index++) {
            uint32_t value = index;
            for (int bit = 0; bit < 8; bit++)
                value = (value & 1) ? (0xEDB88320u ^ (value >> 1)) : (value >> 1);
            table[index] = value;
        }
    });
    const uint8_t *cursor = (const uint8_t *)bytes;
    for (NSUInteger index = 0; index < length; index++)
        crc = table[(crc ^ cursor[index]) & 0xFF] ^ (crc >> 8);
    return crc;
}

uint32_t ZQLCrc32Final(uint32_t crc) {
    return crc ^ 0xFFFFFFFFu;
}

@implementation ZQLBackupZipWriter {
    int _fd;
    NSMutableArray<NSDictionary *> *_central;
    unsigned long long _offset;
    unsigned long long _contentBytes;
    unsigned long long _entryBytes;
    uint32_t _entryCrc;
    unsigned long long _entryStart;
    BOOL _entryOpen;
    NSString *_entryName;
    uint16_t _dosTime;
    uint16_t _dosDate;
}

- (nullable instancetype)initWithPath:(NSString *)path {
    self = [super init];
    if (!self) return nil;
    NSString *directory = [path stringByDeletingLastPathComponent];
    if (directory.length > 0 &&
        ![[NSFileManager defaultManager] createDirectoryAtPath:directory
                                   withIntermediateDirectories:YES
                                                    attributes:nil
                                                         error:nil]) return nil;
    _fd = open(path.fileSystemRepresentation, O_WRONLY | O_CREAT | O_TRUNC, 0644);
    if (_fd < 0) return nil;
    _central = [NSMutableArray array];
    _entryCrc = 0xFFFFFFFFu;

    time_t now = time(NULL);
    struct tm parts;
    localtime_r(&now, &parts);
    int year = parts.tm_year + 1900;
    _dosTime = (uint16_t)(((parts.tm_hour & 0x1F) << 11) | ((parts.tm_min & 0x3F) << 5) |
                          ((parts.tm_sec / 2) & 0x1F));
    _dosDate = year < 1980
        ? (uint16_t)((1 << 5) | 1)
        : (uint16_t)(((year - 1980) << 9) | (((parts.tm_mon + 1) & 0x0F) << 5) | (parts.tm_mday & 0x1F));
    return self;
}

- (void)dealloc {
    if (_fd >= 0) close(_fd);
}

- (unsigned long long)contentBytes {
    return _contentBytes;
}

- (void)writeRaw:(const void *)bytes length:(NSUInteger)length {
    if (length == 0) return;
    const uint8_t *cursor = (const uint8_t *)bytes;
    NSUInteger written = 0;
    while (written < length) {
        ssize_t count = write(_fd, cursor + written, length - written);
        if (count <= 0) ZQLRaise(@"Unable to write the backup ZIP: %s", strerror(errno));
        written += (NSUInteger)count;
    }
    _offset += length;
}

- (void)writeAt:(unsigned long long)offset bytes:(const void *)bytes length:(NSUInteger)length {
    const uint8_t *cursor = (const uint8_t *)bytes;
    NSUInteger written = 0;
    while (written < length) {
        ssize_t count = pwrite(_fd, cursor + written, length - written, (off_t)(offset + written));
        if (count <= 0) ZQLRaise(@"Unable to write the backup ZIP: %s", strerror(errno));
        written += (NSUInteger)count;
    }
}

- (void)beginEntry:(NSString *)name {
    if (_entryOpen) ZQLRaise(@"ZIP entry %@ is still open", _entryName ?: @"");
    if (_central.count >= 0xFFFF) ZQLRaise(@"Backup contains too many files");
    NSData *nameData = [name dataUsingEncoding:NSUTF8StringEncoding];
    if (!nameData || nameData.length > 0xFFFF) ZQLRaise(@"Invalid ZIP entry: %@", name);

    _entryStart = _offset;
    uint8_t header[30];
    memset(header, 0, sizeof(header));
    ZQLPut32(header + 0, 0x04034b50u);
    ZQLPut16(header + 4, 10);
    ZQLPut16(header + 6, 0x0800);
    ZQLPut16(header + 10, _dosTime);
    ZQLPut16(header + 12, _dosDate);
    ZQLPut16(header + 26, (uint16_t)nameData.length);
    [self writeRaw:header length:sizeof(header)];
    [self writeRaw:nameData.bytes length:nameData.length];

    _entryOpen = YES;
    _entryBytes = 0;
    _entryCrc = 0xFFFFFFFFu;
    _entryName = [name copy];
}

- (void)appendData:(NSData *)data {
    if (!_entryOpen) ZQLRaise(@"ZIP entry is not open");
    unsigned long long length = data.length;
    if ((unsigned long long)_entryBytes + length > (unsigned long long)ZQLBackupMaxArchiveEntryBytes ||
        _contentBytes + length > (unsigned long long)ZQLBackupMaxArchiveBytes)
        ZQLRaise(@"Backup ZIP exceeds the supported size");
    _entryCrc = ZQLCrc32Update(_entryCrc, data.bytes, data.length);
    [self writeRaw:data.bytes length:data.length];
    _entryBytes += length;
    _contentBytes += length;
}

- (void)appendFile:(NSString *)path {
    int fd = open(path.fileSystemRepresentation, O_RDONLY);
    if (fd < 0) ZQLRaise(@"Unable to read plugin file: %@", path);
    uint8_t buffer[8192];
    @try {
        while (true) {
            ssize_t count = read(fd, buffer, sizeof(buffer));
            if (count < 0) ZQLRaise(@"Unable to read plugin file: %@", path);
            if (count == 0) break;
            [self appendData:[NSData dataWithBytes:buffer length:(NSUInteger)count]];
        }
    } @catch (NSException *exception) {
        close(fd);
        @throw;
    }
    close(fd);
}

- (void)endEntry {
    if (!_entryOpen) ZQLRaise(@"ZIP entry is not open");
    if (_offset > 0xFFFFFFFFull || _entryBytes > 0xFFFFFFFFull)
        ZQLRaise(@"Backup ZIP exceeds the supported size");

    uint8_t patch[12];
    ZQLPut32(patch + 0, ZQLCrc32Final(_entryCrc));
    ZQLPut32(patch + 4, (uint32_t)_entryBytes);
    ZQLPut32(patch + 8, (uint32_t)_entryBytes);
    [self writeAt:_entryStart + 14 bytes:patch length:sizeof(patch)];

    [_central addObject:@{
        @"name": _entryName,
        @"crc": @(ZQLCrc32Final(_entryCrc)),
        @"size": @(_entryBytes),
        @"offset": @(_entryStart),
    }];
    _entryOpen = NO;
    _entryName = nil;
    _entryBytes = 0;
    _entryCrc = 0xFFFFFFFFu;
}

- (void)finish {
    if (_entryOpen) ZQLRaise(@"ZIP entry %@ is still open", _entryName ?: @"");
    if (_central.count >= 0xFFFF) ZQLRaise(@"Backup contains too many files");

    unsigned long long centralStart = _offset;
    for (NSDictionary *entry in _central) {
        NSData *nameData = [entry[@"name"] dataUsingEncoding:NSUTF8StringEncoding];
        if (!nameData || nameData.length > 0xFFFF) ZQLRaise(@"Invalid ZIP entry: %@", entry[@"name"]);
        uint8_t header[46];
        memset(header, 0, sizeof(header));
        ZQLPut32(header + 0, 0x02014b50u);
        ZQLPut16(header + 4, 20);
        ZQLPut16(header + 6, 10);
        ZQLPut16(header + 8, 0x0800);
        ZQLPut16(header + 12, _dosTime);
        ZQLPut16(header + 14, _dosDate);
        ZQLPut32(header + 16, [entry[@"crc"] unsignedIntValue]);
        ZQLPut32(header + 20, (uint32_t)[entry[@"size"] unsignedLongLongValue]);
        ZQLPut32(header + 24, (uint32_t)[entry[@"size"] unsignedLongLongValue]);
        ZQLPut16(header + 28, (uint16_t)nameData.length);
        ZQLPut32(header + 42, (uint32_t)[entry[@"offset"] unsignedLongLongValue]);
        [self writeRaw:header length:sizeof(header)];
        [self writeRaw:nameData.bytes length:nameData.length];
    }
    if (_offset > 0xFFFFFFFFull) ZQLRaise(@"Backup ZIP exceeds the supported size");
    unsigned long long centralSize = _offset - centralStart;

    uint8_t trailer[22];
    memset(trailer, 0, sizeof(trailer));
    ZQLPut32(trailer + 0, 0x06054b50u);
    ZQLPut16(trailer + 8, (uint16_t)_central.count);
    ZQLPut16(trailer + 10, (uint16_t)_central.count);
    ZQLPut32(trailer + 12, (uint32_t)centralSize);
    ZQLPut32(trailer + 16, (uint32_t)centralStart);
    [self writeRaw:trailer length:sizeof(trailer)];

    close(_fd);
    _fd = -1;
}

@end
