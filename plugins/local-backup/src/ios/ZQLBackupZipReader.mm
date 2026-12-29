#import "ZQLBackupZipReader.h"

#import "ZQLBackupArchive.h"
#import "ZQLBackupZipWriter.h"

#include <compression.h>
#include <dlfcn.h>
#include <errno.h>
#include <fcntl.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

static uint16_t ZQLGet16(const uint8_t *bytes) {
    return (uint16_t)(bytes[0] | ((uint16_t)bytes[1] << 8));
}

static uint32_t ZQLGet32(const uint8_t *bytes) {
    return (uint32_t)bytes[0] | ((uint32_t)bytes[1] << 8) |
           ((uint32_t)bytes[2] << 16) | ((uint32_t)bytes[3] << 24);
}

static void ZQLEnsureCompressionLoaded(void) {
    static dispatch_once_t once;
    dispatch_once(&once, ^{
        dlopen("/usr/lib/libcompression.dylib", RTLD_LAZY | RTLD_GLOBAL);
    });
}

@implementation ZQLBackupZipEntry
@end

@implementation ZQLBackupZipReader {
    int _fd;
    unsigned long long _size;
    NSArray<ZQLBackupZipEntry *> *_entries;
}

- (instancetype)initWithPath:(NSString *)path {
    self = [super init];
    if (!self) return nil;
    _fd = open(path.fileSystemRepresentation, O_RDONLY);
    if (_fd < 0) ZQLRaise(@"Unable to read the selected backup ZIP");
    struct stat info;
    if (fstat(_fd, &info) != 0) ZQLRaise(@"Unable to read the selected backup ZIP");
    _size = (unsigned long long)info.st_size;
    _entries = [self parseCentralDirectory];
    return self;
}

- (void)dealloc {
    if (_fd >= 0) close(_fd);
}

- (NSArray<ZQLBackupZipEntry *> *)entries {
    return _entries;
}

- (BOOL)readAt:(unsigned long long)offset length:(NSUInteger)length into:(void *)buffer {
    NSUInteger done = 0;
    while (done < length) {
        ssize_t count = pread(_fd, (uint8_t *)buffer + done, length - done, (off_t)(offset + done));
        if (count <= 0) return NO;
        done += (NSUInteger)count;
    }
    return YES;
}

- (NSArray<ZQLBackupZipEntry *> *)parseCentralDirectory {
    if (_size < 22) ZQLRaise(@"Unsupported ZIP archive format");

    NSUInteger tailLength = (NSUInteger)MIN(_size, (unsigned long long)(22 + 65535));
    NSMutableData *tail = [NSMutableData dataWithLength:tailLength];
    if (![self readAt:_size - tailLength length:tailLength into:tail.mutableBytes])
        ZQLRaise(@"Unsupported ZIP archive format");

    const uint8_t *bytes = (const uint8_t *)tail.bytes;
    long long index = (long long)tailLength - 22;
    for (; index >= 0; index--) {
        if (ZQLGet32(bytes + index) == 0x06054b50u) break;
    }
    if (index < 0) ZQLRaise(@"Unsupported ZIP archive format");

    uint16_t totalEntries = ZQLGet16(bytes + index + 10);
    uint32_t centralSize = ZQLGet32(bytes + index + 12);
    uint32_t centralOffset = ZQLGet32(bytes + index + 16);
    if (totalEntries == 0xFFFF || centralSize == 0xFFFFFFFFu || centralOffset == 0xFFFFFFFFu)
        ZQLRaise(@"Unsupported ZIP archive format");
    if ((unsigned long long)centralOffset + centralSize > _size || centralSize > (64u << 20))
        ZQLRaise(@"Unsupported ZIP archive format");

    NSMutableData *central = [NSMutableData dataWithLength:centralSize];
    if (centralSize > 0 && ![self readAt:centralOffset length:centralSize into:central.mutableBytes])
        ZQLRaise(@"Unsupported ZIP archive format");

    const uint8_t *record = (const uint8_t *)central.bytes;
    NSUInteger position = 0;
    NSMutableArray<ZQLBackupZipEntry *> *entries = [NSMutableArray arrayWithCapacity:totalEntries];
    for (uint16_t entryIndex = 0; entryIndex < totalEntries; entryIndex++) {
        if (position + 46 > centralSize) ZQLRaise(@"Unsupported ZIP archive format");
        if (ZQLGet32(record + position) != 0x02014b50u) ZQLRaise(@"Unsupported ZIP archive format");
        uint16_t flags = ZQLGet16(record + position + 8);
        uint16_t method = ZQLGet16(record + position + 10);
        uint32_t crc = ZQLGet32(record + position + 16);
        uint32_t compressedSize = ZQLGet32(record + position + 20);
        uint32_t uncompressedSize = ZQLGet32(record + position + 24);
        uint16_t nameLength = ZQLGet16(record + position + 28);
        uint16_t extraLength = ZQLGet16(record + position + 30);
        uint16_t commentLength = ZQLGet16(record + position + 32);
        uint32_t localOffset = ZQLGet32(record + position + 42);
        unsigned long long recordLength = 46ull + nameLength + extraLength + commentLength;
        if (position + recordLength > centralSize) ZQLRaise(@"Unsupported ZIP archive format");

        NSString *name = [[NSString alloc] initWithBytes:record + position + 46
                                                  length:nameLength
                                                encoding:NSUTF8StringEncoding];
        if (!name) name = @"";
        ZQLBackupZipEntry *entry = [ZQLBackupZipEntry new];
        entry.name = name;
        entry.isDirectory = [name hasSuffix:@"/"];
        entry.flags = flags;
        entry.method = method;
        entry.crc = crc;
        entry.compressedSize = compressedSize;
        entry.uncompressedSize = uncompressedSize;
        entry.localHeaderOffset = localOffset;
        if (compressedSize == 0xFFFFFFFFu || uncompressedSize == 0xFFFFFFFFu || localOffset == 0xFFFFFFFFu)
            ZQLRaise(@"Unsupported ZIP archive format");
        if (flags & 0x1) ZQLRaise(@"Unsupported ZIP entry: %@", name);
        if (method != 0 && method != 8) ZQLRaise(@"unsupported compression method");
        [entries addObject:entry];
        position += (NSUInteger)recordLength;
    }
    return entries;
}

- (unsigned long long)dataOffsetForEntry:(ZQLBackupZipEntry *)entry {
    uint8_t header[30];
    if (![self readAt:entry.localHeaderOffset length:sizeof(header) into:header])
        ZQLRaise(@"unexpected EOF");
    if (ZQLGet32(header) != 0x04034b50u) ZQLRaise(@"invalid LOC header (signature)");
    uint16_t nameLength = ZQLGet16(header + 26);
    uint16_t extraLength = ZQLGet16(header + 28);
    unsigned long long offset = entry.localHeaderOffset + 30ull + nameLength + extraLength;
    if (offset + entry.compressedSize > _size) ZQLRaise(@"unexpected EOF");
    return offset;
}

- (void)extractStored:(ZQLBackupZipEntry *)entry
           dataOffset:(unsigned long long)dataOffset
                 from:(int)output
            maxEntry:(unsigned long long)maxEntry
            maxTotal:(unsigned long long)maxTotal
                total:(unsigned long long *)total
                  crc:(uint32_t *)crc
              written:(unsigned long long *)written {
    uint8_t buffer[8192];
    unsigned long long remaining = entry.compressedSize;
    unsigned long long offset = dataOffset;
    while (remaining > 0) {
        NSUInteger chunk = (NSUInteger)MIN(remaining, sizeof(buffer));
        ssize_t count = pread(_fd, buffer, chunk, (off_t)offset);
        if (count <= 0) ZQLRaise(@"unexpected EOF");
        if (*written + (unsigned long long)count > maxEntry || *total + (unsigned long long)count > maxTotal)
            ZQLRaise(@"Backup ZIP expands beyond the supported size");
        if (write(output, buffer, (size_t)count) != count)
            ZQLRaise(@"Unable to stage ZIP directory: %@", entry.name);
        *crc = ZQLCrc32Update(*crc, buffer, (NSUInteger)count);
        *written += (unsigned long long)count;
        *total += (unsigned long long)count;
        offset += (unsigned long long)count;
        remaining -= (unsigned long long)count;
    }
}

- (void)extractDeflated:(ZQLBackupZipEntry *)entry
             dataOffset:(unsigned long long)dataOffset
                   from:(int)output
              maxEntry:(unsigned long long)maxEntry
              maxTotal:(unsigned long long)maxTotal
                  total:(unsigned long long *)total
                    crc:(uint32_t *)crc
                written:(unsigned long long *)written {
    ZQLEnsureCompressionLoaded();
    compression_stream stream;
    if (compression_stream_init(&stream, COMPRESSION_STREAM_DECODE, COMPRESSION_ZLIB) != COMPRESSION_STATUS_OK)
        ZQLRaise(@"unsupported compression method");

    uint8_t input[8192];
    uint8_t outBuffer[16384];
    unsigned long long inputOffset = dataOffset;
    unsigned long long inputRemaining = entry.compressedSize;
    BOOL inputDone = NO;
    BOOL ended = NO;
    @try {
        while (!ended) {
            if (stream.src_size == 0 && inputRemaining > 0) {
                NSUInteger chunk = (NSUInteger)MIN(inputRemaining, sizeof(input));
                ssize_t count = pread(_fd, input, chunk, (off_t)inputOffset);
                if (count <= 0) ZQLRaise(@"unexpected EOF");
                stream.src_ptr = input;
                stream.src_size = (size_t)count;
                inputOffset += (unsigned long long)count;
                inputRemaining -= (unsigned long long)count;
            }
            if (stream.src_size == 0 && inputRemaining == 0) inputDone = YES;

            NSUInteger capacity = sizeof(outBuffer);
            NSUInteger sourceBefore = stream.src_size;
            stream.dst_ptr = outBuffer;
            stream.dst_size = capacity;
            compression_status status = compression_stream_process(
                &stream, inputDone ? COMPRESSION_STREAM_FINALIZE : 0);
            NSUInteger produced = capacity - stream.dst_size;
            NSUInteger consumed = sourceBefore - stream.src_size;

            if (status == COMPRESSION_STATUS_ERROR) ZQLRaise(@"invalid ZIP entry: %@", entry.name);
            if (produced > 0) {
                if (*written + produced > maxEntry || *total + produced > maxTotal)
                    ZQLRaise(@"Backup ZIP expands beyond the supported size");
                if (write(output, outBuffer, produced) != (ssize_t)produced)
                    ZQLRaise(@"Unable to stage ZIP directory: %@", entry.name);
                *crc = ZQLCrc32Update(*crc, outBuffer, produced);
                *written += produced;
                *total += produced;
            }
            if (status == COMPRESSION_STATUS_END) ended = YES;
            else if (consumed == 0 && produced == 0 && inputDone) ZQLRaise(@"unexpected EOF");
        }
    } @catch (NSException *exception) {
        compression_stream_destroy(&stream);
        @throw;
    }
    compression_stream_destroy(&stream);
}

- (void)extractEntry:(ZQLBackupZipEntry *)entry
              toPath:(NSString *)destination
            maxEntry:(unsigned long long)maxEntry
            maxTotal:(unsigned long long)maxTotal
               total:(unsigned long long *)total {
    if (entry.isDirectory) return;
    unsigned long long dataOffset = [self dataOffsetForEntry:entry];

    int output = open(destination.fileSystemRepresentation, O_WRONLY | O_CREAT | O_TRUNC, 0644);
    if (output < 0) ZQLRaise(@"Unable to stage ZIP directory: %@", entry.name);

    uint32_t crc = 0xFFFFFFFFu;
    unsigned long long written = 0;
    @try {
        if (entry.method == 0) {
            [self extractStored:entry dataOffset:dataOffset from:output
                       maxEntry:maxEntry maxTotal:maxTotal total:total crc:&crc written:&written];
        } else {
            [self extractDeflated:entry dataOffset:dataOffset from:output
                        maxEntry:maxEntry maxTotal:maxTotal total:total crc:&crc written:&written];
        }
    } @catch (NSException *exception) {
        close(output);
        @throw;
    }
    close(output);

    if (written != entry.uncompressedSize)
        ZQLRaise(@"invalid entry size (expected %llu but was %llu)", entry.uncompressedSize, written);
    uint32_t actual = ZQLCrc32Final(crc);
    if (actual != entry.crc)
        ZQLRaise(@"invalid entry CRC (expected %08x but was %08x)", entry.crc, actual);
}

@end
