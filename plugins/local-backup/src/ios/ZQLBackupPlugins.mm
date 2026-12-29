#import "ZQLBackupPlugins.h"

#import "Bridge.h"
#import "Logger.h"
#import "ZQLBackupArchive.h"

#include <stdio.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

/** Unwraps callBridgeMethodHelper's `{ result: ... }` layer for `valenced.plugins.*` names. */
static NSDictionary *ZQLBridgePayload(NSDictionary *response) {
    id wrapped = [response objectForKey:@"result"];
    return [wrapped isKindOfClass:[NSDictionary class]] ? wrapped : @{};
}

static NSString *ZQLBridgeErrorMessage(id error) {
    if ([error isKindOfClass:[NSString class]]) return error;
    if ([error isKindOfClass:[NSDictionary class]]) {
        id message = ((NSDictionary *)error)[@"message"];
        if ([message isKindOfClass:[NSString class]]) return message;
        return @"Unknown Objective-C exception";
    }
    return [error description] ?: @"Unknown Objective-C exception";
}

/**
 * Records `held` for a plugin through the host bridge. Tolerates a missing record
 * and any failure while clearing held, because SourcesStore writes those on Android too.
 */
static void ZQLSetHeld(NSString *pluginId, BOOL held) {
    NSDictionary *response = callBridgeMethodHelper(@"valenced.plugins.setHeld", @[pluginId, @(held)]);
    id error = ZQLBridgePayload(response)[@"error"];
    if (!error) return;
    NSString *message = ZQLBridgeErrorMessage(error);
    if (!held || [message rangeOfString:@"Unknown plugin"].location != NSNotFound) {
        ValencedLog(@"LocalBackup: setHeld(%@, %@) skipped: %@", pluginId, held ? @"YES" : @"NO", message);
        return;
    }
    ZQLRaise(@"%@", message);
}

static BOOL ZQLDirectoryExists(NSString *path) {
    struct stat info;
    return stat(path.fileSystemRepresentation, &info) == 0 && S_ISDIR(info.st_mode);
}

static BOOL ZQLPathExists(NSString *path) {
    struct stat info;
    return stat(path.fileSystemRepresentation, &info) == 0;
}

static void ZQLMovePath(NSString *from, NSString *to, NSString *message) {
    NSError *error = nil;
    if ([[NSFileManager defaultManager] moveItemAtPath:from toPath:to error:&error]) return;
    ValencedLog(@"LocalBackup: %@: %@", message, error.localizedDescription ?: @"move failed");
    ZQLRaise(@"%@", message);
}

static void ZQLCopyTree(NSString *from, NSString *to, NSString *message) {
    NSError *error = nil;
    if ([[NSFileManager defaultManager] copyItemAtPath:from toPath:to error:&error]) return;
    ValencedLog(@"LocalBackup: %@: %@", message, error.localizedDescription ?: @"copy failed");
    ZQLRaise(@"%@", message);
}

static void ZQLRemoveTree(NSString *path) {
    [[NSFileManager defaultManager] removeItemAtPath:path error:nil];
}

static NSString *ZQLUniqueName(NSString *prefix, NSString *pluginId) {
    return [NSString stringWithFormat:@"%@-%@-%@", prefix, [[NSUUID UUID] UUIDString], pluginId];
}

NSArray<NSString *> *ZQLBackupPluginsRestore(NSString *sessionDir,
                                             NSString *distRootPath,
                                             NSArray<NSString *> *pluginIds) {
    NSDictionary *backup = ZQLReadJSONObjectFile([sessionDir stringByAppendingPathComponent:ZQLBackupEntry]);
    NSSet<NSString *> *declared = [NSSet setWithArray:ZQLEmbeddedPluginIds(backup)];
    BOOL present = ZQLAllDistinct(pluginIds);
    for (NSString *pluginId in pluginIds) {
        if (![declared containsObject:pluginId]) present = NO;
    }
    if (!present) ZQLRaise(@"Requested plugin files are not present in this backup");
    if (pluginIds.count == 0) return @[];

    NSString *distRoot = ZQLCanonicalPath(distRootPath);
    if (!ZQLDirectoryExists(distRoot) &&
        ![[NSFileManager defaultManager] createDirectoryAtPath:distRoot
                                  withIntermediateDirectories:YES
                                                   attributes:nil
                                                        error:nil] &&
        !ZQLDirectoryExists(distRoot))
        ZQLRaise(@"Unable to access plugin directory");

    NSString *canonicalSession = ZQLCanonicalPath(sessionDir);
    NSMutableDictionary<NSString *, NSString *> *staged = [NSMutableDictionary dictionary];
    NSMutableDictionary<NSString *, id> *previous = [NSMutableDictionary dictionary];
    NSMutableArray<NSString *> *committed = [NSMutableArray array];
    NSMutableArray<NSString *> *sourcesChanged = [NSMutableArray array];

    @try {
        for (NSString *pluginId in pluginIds) {
            NSString *source = ZQLCanonicalPath([sessionDir stringByAppendingPathComponent:
                                                 [@"plugins" stringByAppendingPathComponent:pluginId]]);
            if (!ZQLIsUnderDirectory(source, canonicalSession) || !ZQLDirectoryExists(source))
                ZQLRaise(@"Embedded plugin directory is missing: %@", pluginId);
            ZQLValidateEmbeddedPlugin(source, pluginId, ZQLPluginEntry(backup, pluginId));

            NSString *target = [distRoot stringByAppendingPathComponent:ZQLUniqueName(@".backup", pluginId)];
            ZQLCopyTree(source, target, [NSString stringWithFormat:@"Unable to stage plugin \"%@\"", pluginId]);
            staged[pluginId] = target;
        }

        for (NSString *pluginId in pluginIds) {
            NSString *destination = [distRoot stringByAppendingPathComponent:pluginId];
            NSString *prior = nil;
            if (ZQLPathExists(destination)) {
                prior = [distRoot stringByAppendingPathComponent:ZQLUniqueName(@".backup-previous", pluginId)];
                ZQLMovePath(destination, prior,
                            [NSString stringWithFormat:@"Unable to replace plugin \"%@\"", pluginId]);
            }
            previous[pluginId] = prior ?: [NSNull null];
            [committed addObject:pluginId];
            ZQLMovePath(staged[pluginId], destination,
                        [NSString stringWithFormat:@"Unable to install plugin \"%@\"", pluginId]);
        }

        for (NSString *pluginId in pluginIds) {
            NSDictionary *source = ZQLOptDictionary(ZQLPluginEntry(backup, pluginId), @"source");
            ZQLSetHeld(pluginId, source ? ZQLOptBool(source, @"held") : NO);
            [sourcesChanged addObject:pluginId];
        }
    } @catch (NSException *error) {
        for (NSString *pluginId in [committed reverseObjectEnumerator]) {
            NSString *destination = [distRoot stringByAppendingPathComponent:pluginId];
            if (ZQLPathExists(destination)) {
                [[NSFileManager defaultManager] removeItemAtPath:destination error:nil];
                if (ZQLPathExists(destination))
                    ValencedLog(@"LocalBackup: Unable to remove plugin \"%@\" during rollback", pluginId);
            }
            NSString *prior = previous[pluginId];
            if ([prior isKindOfClass:[NSString class]] &&
                ![[NSFileManager defaultManager] moveItemAtPath:prior toPath:destination error:nil])
                ValencedLog(@"LocalBackup: Unable to restore plugin \"%@\" during rollback", pluginId);
        }
        // Sources have no read API on iOS, so held flags stay as recorded.
        if (sourcesChanged.count > 0)
            ValencedLog(@"LocalBackup: held flags left at their restored value after rollback (%lu plugins)",
                        (unsigned long)sourcesChanged.count);
        for (NSString *target in staged.allValues) {
            if (ZQLPathExists(target)) {
                [[NSFileManager defaultManager] removeItemAtPath:target error:nil];
                if (ZQLPathExists(target))
                    ValencedLog(@"LocalBackup: Unable to remove staged plugin files");
            }
        }
        @throw;
    }

    for (NSString *pluginId in pluginIds) {
        NSString *prior = previous[pluginId];
        if ([prior isKindOfClass:[NSString class]]) ZQLRemoveTree(prior);
    }
    return pluginIds;
}

NSArray<NSString *> *ZQLBackupPluginsRestoreUpdatePreferences(NSString *sessionDir,
                                                              NSArray<NSString *> *pluginIds) {
    NSDictionary *backup = ZQLReadJSONObjectFile([sessionDir stringByAppendingPathComponent:ZQLBackupEntry]);
    NSDictionary *plugins = ZQLOptDictionary(backup, @"plugins");
    if (!plugins) ZQLRaise(@"Backup is missing plugin data");

    BOOL present = ZQLAllDistinct(pluginIds);
    for (NSString *pluginId in pluginIds) {
        NSDictionary *plugin = ZQLOptDictionary(plugins, pluginId);
        NSDictionary *source = plugin ? ZQLOptDictionary(plugin, @"source") : nil;
        if (!source || ![source objectForKey:@"repo"] || [source[@"repo"] isKindOfClass:[NSNull class]])
            present = NO;
    }
    if (!present) ZQLRaise(@"Requested update preferences are not present in this backup");

    for (NSString *pluginId in pluginIds) {
        NSDictionary *source = ZQLOptDictionary(ZQLPluginEntry(backup, pluginId), @"source");
        ZQLSetHeld(pluginId, source ? ZQLOptBool(source, @"held") : NO);
    }
    return pluginIds;
}
