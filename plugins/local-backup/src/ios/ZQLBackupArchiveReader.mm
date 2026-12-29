#import "ZQLBackupArchiveReader.h"

#import "ZQLBackupArchive.h"
#import "ZQLBackupZipReader.h"

#include <sys/stat.h>

static void ZQLStageDirectory(NSString *path, NSString *name) {
    if ([[NSFileManager defaultManager] createDirectoryAtPath:path
                                  withIntermediateDirectories:YES
                                                   attributes:nil
                                                        error:nil]) return;
    struct stat info;
    if (stat(path.fileSystemRepresentation, &info) == 0 && S_ISDIR(info.st_mode)) return;
    ZQLRaise(@"Unable to stage ZIP directory: %@", name);
}

NSString *ZQLBackupArchiveRead(NSString *zipPath, NSString *sessionDir) {
    NSFileManager *fileManager = [NSFileManager defaultManager];
    [fileManager removeItemAtPath:sessionDir error:nil];
    if (![fileManager createDirectoryAtPath:sessionDir
                withIntermediateDirectories:YES
                                 attributes:nil
                                      error:nil]) {
        struct stat info;
        if (!(stat(sessionDir.fileSystemRepresentation, &info) == 0 && S_ISDIR(info.st_mode)))
            ZQLRaise(@"Unable to create backup staging directory");
    }

    ZQLBackupZipReader *reader = [[ZQLBackupZipReader alloc] initWithPath:zipPath];
    NSString *canonicalSession = ZQLCanonicalPath(sessionDir);
    NSMutableSet<NSString *> *seen = [NSMutableSet set];
    unsigned long long totalBytes = 0;
    unsigned long long entryCount = 0;
    NSString *backupContents = nil;

    for (ZQLBackupZipEntry *entry in reader.entries) {
        if (++entryCount > (unsigned long long)ZQLBackupMaxArchiveEntries)
            ZQLRaise(@"Backup ZIP contains too many entries");

        NSString *rawName = entry.name;
        NSString *name = rawName;
        if ([name hasSuffix:@"/"]) name = [name substringToIndex:name.length - 1];
        if (!ZQLIsSafeArchivePath(name)) ZQLRaise(@"Unsafe ZIP entry path: %@", rawName);
        if ([seen containsObject:name]) ZQLRaise(@"Duplicate ZIP entry: %@", name);
        [seen addObject:name];

        NSArray<NSString *> *parts = ZQLPathComponents(name);
        BOOL allowed = [name isEqualToString:ZQLBackupEntry] ||
            [name isEqualToString:ZQLBackupBackgroundEntry] ||
            ([name hasPrefix:@"plugins/"] && (parts.count >= 3 || entry.isDirectory)) ||
            ([name hasPrefix:@"plugin-data/"] && parts.count >= 3 && !entry.isDirectory);
        if (!allowed) ZQLRaise(@"Unsupported ZIP entry: %@", name);

        NSString *output = ZQLCanonicalPath([sessionDir stringByAppendingPathComponent:name]);
        if (!ZQLIsUnderDirectory(output, canonicalSession))
            ZQLRaise(@"ZIP entry escapes the staging directory: %@", name);

        if (entry.isDirectory) {
            if (!([name isEqualToString:@"plugins"] || [name hasPrefix:@"plugins/"]))
                ZQLRaise(@"Unexpected ZIP directory: %@", name);
            ZQLStageDirectory(output, name);
            continue;
        }

        ZQLStageDirectory([output stringByDeletingLastPathComponent], name);
        unsigned long long maxEntry = [name isEqualToString:ZQLBackupEntry]
            ? (unsigned long long)ZQLBackupMaxBackupJsonBytes
            : (unsigned long long)ZQLBackupMaxArchiveEntryBytes;
        [reader extractEntry:entry
                      toPath:output
                    maxEntry:maxEntry
                    maxTotal:(unsigned long long)ZQLBackupMaxArchiveBytes
                       total:&totalBytes];
        if ([name isEqualToString:ZQLBackupEntry]) backupContents = ZQLReadTextFile(output);
    }

    if (!backupContents) ZQLRaise(@"Backup ZIP is missing backup.json");
    NSDictionary *backup = ZQLParseJSONObject(backupContents);
    ZQLValidateBackupHeader(backup);

    NSArray<NSString *> *declaredPlugins = ZQLEmbeddedPluginIds(backup);
    NSSet<NSString *> *declaredPluginData = ZQLPluginDataEntries(backup);

    NSMutableSet<NSString *> *archivedPlugins = [NSMutableSet set];
    NSMutableSet<NSString *> *archivedPluginData = [NSMutableSet set];
    for (NSString *name in seen) {
        if ([name hasPrefix:@"plugins/"]) {
            NSArray<NSString *> *parts = ZQLPathComponents(name);
            if (parts.count > 1) [archivedPlugins addObject:parts[1]];
        }
        if ([name hasPrefix:@"plugin-data/"]) [archivedPluginData addObject:name];
    }

    if (![archivedPlugins isEqualToSet:[NSSet setWithArray:declaredPlugins]])
        ZQLRaise(@"Backup ZIP plugin files do not match backup.json");
    if (![archivedPluginData isEqualToSet:declaredPluginData])
        ZQLRaise(@"Backup ZIP plugin data does not match backup.json");

    for (NSString *pluginId in declaredPlugins) {
        NSString *pluginDir = [sessionDir stringByAppendingPathComponent:[@"plugins" stringByAppendingPathComponent:pluginId]];
        ZQLValidateEmbeddedPlugin(pluginDir, pluginId, ZQLPluginEntry(backup, pluginId));
    }

    NSString *background = [sessionDir stringByAppendingPathComponent:ZQLBackupBackgroundEntry];
    struct stat info;
    BOOL hasBackgroundFile = stat(background.fileSystemRepresentation, &info) == 0 && S_ISREG(info.st_mode);
    if (hasBackgroundFile != ZQLHasBackground(backup))
        ZQLRaise(@"Backup ZIP background image does not match backup.json");

    return backupContents;
}
