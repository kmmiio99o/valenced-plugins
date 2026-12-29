#import "ZQLBackupArchiveWriter.h"

#import "ZQLBackupArchive.h"
#import "ZQLBackupPluginData.h"
#import "ZQLBackupZipWriter.h"

#include <sys/stat.h>
#include <unistd.h>

@interface ZQLArchivePluginFile : NSObject
@property (nonatomic, copy) NSString *pluginId;
@property (nonatomic, copy) NSString *path;
@property (nonatomic, copy) NSString *relativePath;
@end

@implementation ZQLArchivePluginFile
@end

static unsigned long long ZQLFileSize(NSString *path) {
    struct stat info;
    if (stat(path.fileSystemRepresentation, &info) != 0) return 0;
    return (unsigned long long)info.st_size;
}

static unsigned long long ZQLReserveBytes(unsigned long long size, unsigned long long limit, unsigned long long total) {
    const unsigned long long maximum = (unsigned long long)ZQLBackupMaxArchiveBytes;
    if (size > limit || total > maximum || size > maximum - total)
        ZQLRaise(@"Backup ZIP exceeds the supported size");
    return total + size;
}

static unsigned long long ZQLReserveEntry(unsigned long long entryCount) {
    if (entryCount + 1 > (unsigned long long)ZQLBackupMaxArchiveEntries)
        ZQLRaise(@"Backup contains too many files");
    return entryCount + 1;
}

static void ZQLWalkPluginDirectory(NSString *pluginDir,
                                   NSString *pluginId,
                                   NSString *directory,
                                   NSString *relativePrefix,
                                   NSMutableArray<ZQLArchivePluginFile *> *out,
                                   BOOL *foundManifest,
                                   unsigned long long *entryCount,
                                   unsigned long long *totalBytes) {
    NSArray<NSString *> *children = [[NSFileManager defaultManager] contentsOfDirectoryAtPath:directory error:nil];
    if (!children) children = @[];
    for (NSString *child in [children sortedArrayUsingSelector:@selector(compare:)]) {
        NSString *childPath = [directory stringByAppendingPathComponent:child];
        NSString *relative = relativePrefix.length > 0
            ? [relativePrefix stringByAppendingPathComponent:child]
            : child;
        struct stat info;
        if (stat(childPath.fileSystemRepresentation, &info) != 0) continue;
        if (S_ISDIR(info.st_mode)) {
            ZQLWalkPluginDirectory(pluginDir, pluginId, childPath, relative, out, foundManifest,
                                   entryCount, totalBytes);
            continue;
        }
        if (!S_ISREG(info.st_mode)) continue;

        NSString *canonical = ZQLCanonicalPath(childPath);
        if (!ZQLIsUnderDirectory(canonical, pluginDir))
            ZQLRaise(@"Plugin file escapes its package: %@", pluginId);
        if (!ZQLIsSafeArchivePath(relative))
            ZQLRaise(@"Invalid plugin file path: %@", relative);
        if (access(childPath.fileSystemRepresentation, R_OK) != 0)
            ZQLRaise(@"Unable to read plugin file: %@", relative);
        *totalBytes = ZQLReserveBytes((unsigned long long)info.st_size,
                                      (unsigned long long)ZQLBackupMaxArchiveEntryBytes,
                                      *totalBytes);
        *entryCount = ZQLReserveEntry(*entryCount);
        if ([relative isEqualToString:@"manifest.json"]) *foundManifest = YES;

        ZQLArchivePluginFile *file = [ZQLArchivePluginFile new];
        file.pluginId = pluginId;
        file.path = childPath;
        file.relativePath = relative;
        [out addObject:file];
    }
}

void ZQLBackupArchiveWrite(NSString *zipPath,
                           NSString *contents,
                           NSString *backgroundPath,
                           NSString *storageRootPath,
                           NSString *distRootPath,
                           NSString *filesRootPath) {
    NSDictionary *backup = ZQLParseJSONObject(contents);
    ZQLValidateBackupHeader(backup);
    NSData *backupBytes = [contents dataUsingEncoding:NSUTF8StringEncoding];
    if (!backupBytes) ZQLRaise(@"Invalid JSON: contents is not UTF-8");
    if ((long long)backupBytes.length > ZQLBackupMaxBackupJsonBytes)
        ZQLRaise(@"Backup JSON exceeds the supported size");

    unsigned long long totalBytes = (unsigned long long)backupBytes.length;
    unsigned long long entryCount = 1;
    NSString *distRoot = ZQLCanonicalPath(distRootPath);

    NSArray<ZQLPluginDataFile *> *pluginDataFiles = ZQLBackupPluginDataFiles(backup, storageRootPath);
    for (ZQLPluginDataFile *file in pluginDataFiles) {
        totalBytes = ZQLReserveBytes(ZQLFileSize(file.path),
                                     (unsigned long long)ZQLBackupMaxArchiveEntryBytes,
                                     totalBytes);
        entryCount = ZQLReserveEntry(entryCount);
    }

    NSMutableArray<ZQLArchivePluginFile *> *pluginFiles = [NSMutableArray array];
    for (NSString *pluginId in ZQLEmbeddedPluginIds(backup)) {
        NSString *pluginDir = ZQLCanonicalPath([distRoot stringByAppendingPathComponent:pluginId]);
        struct stat info;
        BOOL isDirectory = stat(pluginDir.fileSystemRepresentation, &info) == 0 && S_ISDIR(info.st_mode);
        if (!ZQLIsUnderDirectory(pluginDir, distRoot) || !isDirectory)
            ZQLRaise(@"Embedded plugin directory is missing: %@", pluginId);

        BOOL foundManifest = NO;
        ZQLWalkPluginDirectory(pluginDir, pluginId, pluginDir, @"", pluginFiles, &foundManifest,
                               &entryCount, &totalBytes);
        if (!foundManifest) ZQLRaise(@"Sideloaded plugin \"%@\" has no manifest.json", pluginId);
        ZQLValidateEmbeddedPlugin(pluginDir, pluginId, ZQLPluginEntry(backup, pluginId));
    }

    NSString *background = nil;
    if (ZQLHasBackground(backup)) {
        if (!backgroundPath) ZQLRaise(@"Selected background image is not readable");
        NSString *filesRoot = ZQLCanonicalPath(filesRootPath);
        NSString *source = ZQLCanonicalPath(backgroundPath);
        struct stat info;
        BOOL accessible = stat(source.fileSystemRepresentation, &info) == 0 && S_ISREG(info.st_mode) &&
            access(source.fileSystemRepresentation, R_OK) == 0;
        if (!ZQLIsUnderDirectory(source, filesRoot) || !accessible)
            ZQLRaise(@"Selected background image is not an accessible app file");
        totalBytes = ZQLReserveBytes((unsigned long long)info.st_size,
                                     (unsigned long long)ZQLBackupMaxArchiveEntryBytes,
                                     totalBytes);
        entryCount = ZQLReserveEntry(entryCount);
        background = source;
    }

    ZQLBackupZipWriter *writer = [[ZQLBackupZipWriter alloc] initWithPath:zipPath];
    if (!writer) ZQLRaise(@"Unable to open the selected destination");

    [writer beginEntry:ZQLBackupEntry];
    [writer appendData:backupBytes];
    [writer endEntry];

    for (ZQLArchivePluginFile *file in pluginFiles) {
        NSString *name = [NSString stringWithFormat:@"plugins/%@/%@", file.pluginId, file.relativePath];
        [writer beginEntry:name];
        [writer appendFile:file.path];
        [writer endEntry];
    }
    for (ZQLPluginDataFile *file in pluginDataFiles) {
        NSString *name = [NSString stringWithFormat:@"plugin-data/%@/%@", file.pluginId, file.relativePath];
        [writer beginEntry:name];
        [writer appendFile:file.path];
        [writer endEntry];
    }
    if (background) {
        [writer beginEntry:ZQLBackupBackgroundEntry];
        [writer appendFile:background];
        [writer endEntry];
    }
    [writer finish];
}
