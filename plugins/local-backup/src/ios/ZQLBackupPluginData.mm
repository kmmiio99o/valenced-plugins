#import "ZQLBackupPluginData.h"

#import "ZQLBackupArchive.h"

#include <errno.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

@implementation ZQLPluginDataFile
@end

static BOOL ZQLRegularFileAt(NSString *path) {
    struct stat info;
    return stat(path.fileSystemRepresentation, &info) == 0 && S_ISREG(info.st_mode);
}

static void ZQLCreateDirectory(NSString *path, NSString *context) {
    if ([[NSFileManager defaultManager] createDirectoryAtPath:path
                                  withIntermediateDirectories:YES
                                                   attributes:nil
                                                        error:nil]) return;
    struct stat info;
    if (stat(path.fileSystemRepresentation, &info) == 0 && S_ISDIR(info.st_mode)) return;
    ZQLRaise(@"Unable to create %@: %@", context, path);
}

NSArray<ZQLPluginDataFile *> *ZQLBackupPluginDataFiles(NSDictionary *backup, NSString *storageRootPath) {
    NSString *storageRoot = ZQLCanonicalPath(storageRootPath);
    NSDictionary<NSString *, NSArray<NSString *> *> *assets = ZQLPluginDataAssets(backup);
    NSMutableArray<ZQLPluginDataFile *> *files = [NSMutableArray array];
    for (NSString *pluginId in [assets.allKeys sortedArrayUsingSelector:@selector(compare:)]) {
        NSString *pluginRoot = ZQLCanonicalPath([storageRoot stringByAppendingPathComponent:pluginId]);
        for (NSString *relativePath in assets[pluginId]) {
            NSString *file = ZQLCanonicalPath([pluginRoot stringByAppendingPathComponent:relativePath]);
            struct stat info;
            BOOL readable = stat(file.fileSystemRepresentation, &info) == 0 &&
                S_ISREG(info.st_mode) && access(file.fileSystemRepresentation, R_OK) == 0;
            if (!ZQLIsUnderDirectory(file, pluginRoot) || !readable)
                ZQLRaise(@"Legacy Themes font file is missing: %@", relativePath);
            ZQLPluginDataFile *entry = [ZQLPluginDataFile new];
            entry.pluginId = pluginId;
            entry.relativePath = relativePath;
            entry.path = file;
            [files addObject:entry];
        }
    }
    return files;
}

NSArray<NSString *> *ZQLBackupPluginDataRestore(NSString *sessionDir,
                                                NSDictionary *backup,
                                                NSArray<NSString *> *pluginIds,
                                                NSString *storageRootPath) {
    NSDictionary<NSString *, NSArray<NSString *> *> *declared = ZQLPluginDataAssets(backup);
    BOOL present = ZQLAllDistinct(pluginIds);
    for (NSString *pluginId in pluginIds) {
        if (!declared[pluginId]) present = NO;
    }
    if (!present) ZQLRaise(@"Requested plugin data is not present in this backup");

    NSString *storageRoot = ZQLCanonicalPath(storageRootPath);
    NSString *canonicalSession = ZQLCanonicalPath(sessionDir);
    for (NSString *pluginId in pluginIds) {
        NSString *pluginRoot = ZQLCanonicalPath([storageRoot stringByAppendingPathComponent:pluginId]);
        for (NSString *relativePath in declared[pluginId]) {
            NSString *relative = [NSString stringWithFormat:@"plugin-data/%@/%@", pluginId, relativePath];
            NSString *source = ZQLCanonicalPath([sessionDir stringByAppendingPathComponent:relative]);
            if (!ZQLIsUnderDirectory(source, canonicalSession) || !ZQLRegularFileAt(source))
                ZQLRaise(@"Backup plugin data is missing: %@", relativePath);

            NSString *destination = ZQLCanonicalPath([pluginRoot stringByAppendingPathComponent:relativePath]);
            if (!ZQLIsUnderDirectory(destination, pluginRoot))
                ZQLRaise(@"Plugin data path escapes its storage directory: %@", relativePath);

            ZQLCreateDirectory([destination stringByDeletingLastPathComponent], @"plugin data directory");
            [[NSFileManager defaultManager] removeItemAtPath:destination error:nil];
            NSError *error = nil;
            if (![[NSFileManager defaultManager] copyItemAtPath:source toPath:destination error:&error])
                ZQLRaise(@"Unable to write plugin data: %@ (%@)", relativePath,
                         error.localizedDescription ?: @"copy failed");
        }
    }
    return pluginIds;
}
