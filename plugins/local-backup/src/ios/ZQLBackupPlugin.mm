#import "Bridge.h"
#import "Logger.h"
#import "Plugin.h"
#import "ZQLBackupArchive.h"
#import "ZQLBackupArchiveReader.h"
#import "ZQLBackupArchiveWriter.h"
#import "ZQLBackupDocumentPicker.h"
#import "ZQLBackupPluginData.h"
#import "ZQLBackupPlugins.h"

#include <string.h>
#include <sys/stat.h>

static NSString *const ZQLMethodSaveBackupArchive = @"dev.zaveqo.local-backup.saveBackupArchive";
static NSString *const ZQLMethodPickBackupArchive = @"dev.zaveqo.local-backup.pickBackupArchive";
static NSString *const ZQLMethodApplyBackupArchive = @"dev.zaveqo.local-backup.applyBackupArchive";
static NSString *const ZQLMethodRestoreUpdatePreferences = @"dev.zaveqo.local-backup.restorePluginUpdatePreferences";
static NSString *const ZQLMethodFinishBackupArchive = @"dev.zaveqo.local-backup.finishBackupArchive";

static NSArray<NSString *> *ZQLMethodNames(void) {
    return @[
        ZQLMethodSaveBackupArchive,
        ZQLMethodPickBackupArchive,
        ZQLMethodApplyBackupArchive,
        ZQLMethodRestoreUpdatePreferences,
        ZQLMethodFinishBackupArchive,
    ];
}

/** Renders a bridge value the way Kotlin's toString does, for argument errors. */
static NSString *ZQLDescribeValue(id value) {
    if (!value || value == [NSNull null]) return @"null";
    if ([value isKindOfClass:[NSString class]]) return value;
    if ([value isKindOfClass:[NSNumber class]]) {
        if (CFGetTypeID((__bridge CFTypeRef)value) == CFBooleanGetTypeID())
            return [(NSNumber *)value boolValue] ? @"true" : @"false";
        return [(NSNumber *)value description];
    }
    if ([value isKindOfClass:[NSArray class]]) {
        NSMutableArray<NSString *> *parts = [NSMutableArray array];
        for (id item in (NSArray *)value) [parts addObject:ZQLDescribeValue(item)];
        return [NSString stringWithFormat:@"[%@]", [parts componentsJoinedByString:@", "]];
    }
    if ([value isKindOfClass:[NSDictionary class]]) {
        NSMutableArray<NSString *> *parts = [NSMutableArray array];
        [(NSDictionary *)value enumerateKeysAndObjectsUsingBlock:^(id key, id object, BOOL *stop) {
            [parts addObject:[NSString stringWithFormat:@"%@=%@", ZQLDescribeValue(key), ZQLDescribeValue(object)]];
        }];
        return [NSString stringWithFormat:@"{%@}", [parts componentsJoinedByString:@", "]];
    }
    return [value description];
}

static void ZQLArgFail(NSArray *args, NSUInteger index, NSString *name, NSString *expected, id value)
    __attribute__((noreturn));

static void ZQLArgFail(NSArray *args, NSUInteger index, NSString *name, NSString *expected, id value) {
    BOOL missing = (value == nil || value == [NSNull null]) && index >= args.count;
    ZQLRaise(@"Argument '%@' at index %lu is %@. Expected: %@, Provided: %@ (args size=%lu)",
             name, (unsigned long)index, missing ? @"missing" : @"invalid",
             expected, ZQLDescribeValue(value), (unsigned long)args.count);
}

static id ZQLArgRaw(NSArray *args, NSUInteger index) {
    return index < args.count ? args[index] : nil;
}

static NSString *ZQLArgString(NSArray *args, NSUInteger index, NSString *name) {
    id value = ZQLArgRaw(args, index);
    if (![value isKindOfClass:[NSString class]]) ZQLArgFail(args, index, name, @"String", value);
    return value;
}

/** Kotlin's stringOrNull: a wrong type collapses to nil instead of raising. */
static NSString *ZQLArgStringOrNull(NSArray *args, NSUInteger index) {
    id value = ZQLArgRaw(args, index);
    return [value isKindOfClass:[NSString class]] ? value : nil;
}

static NSArray<NSString *> *ZQLArgStringArray(NSArray *args, NSUInteger index, NSString *name) {
    id value = ZQLArgRaw(args, index);
    if (![value isKindOfClass:[NSArray class]]) ZQLArgFail(args, index, name, @"ArrayList<T>", value);
    NSMutableArray<NSString *> *result = [NSMutableArray arrayWithCapacity:[(NSArray *)value count]];
    for (id item in (NSArray *)value) {
        if (![item isKindOfClass:[NSString class]]) ZQLArgFail(args, index, name, @"ArrayList<T>", value);
        [result addObject:item];
    }
    return result;
}

static BOOL ZQLArgBool(NSArray *args, NSUInteger index, NSString *name) {
    id value = ZQLArgRaw(args, index);
    if (!(value && value != [NSNull null] && [value isKindOfClass:[NSNumber class]] &&
          CFGetTypeID((__bridge CFTypeRef)value) == CFBooleanGetTypeID()))
        ZQLArgFail(args, index, name, @"Boolean", value);
    return [(NSNumber *)value boolValue];
}

static BOOL ZQLIsRegularFile(NSString *path) {
    struct stat info;
    return path.length > 0 && stat(path.fileSystemRepresentation, &info) == 0 && S_ISREG(info.st_mode);
}

@interface ZQLBackupPlugin : NSObject <Plugin>
@end

@implementation ZQLBackupPlugin {
    PluginScope *_scope;
    ZQLBackupDocumentPicker *_picker;
    NSMutableDictionary<NSString *, NSString *> *_sessions;
    NSLock *_lock;
    NSString *_storageRootPath;
    NSString *_distRootPath;
    NSString *_filesRootPath;
}

#pragma mark - Paths

- (NSString *)archiveRoot {
    return [NSTemporaryDirectory() stringByAppendingPathComponent:@"valenced-local-backups"];
}

- (void)resolvePaths {
    NSDictionary *response = callBridgeMethodHelper(@"valenced.plugins.getConstants", @[]);
    id wrapped = [response objectForKey:@"result"];
    NSDictionary *constants = nil;
    if ([wrapped isKindOfClass:[NSDictionary class]]) {
        id inner = [wrapped objectForKey:@"result"];
        constants = [inner isKindOfClass:[NSDictionary class]] ? inner : wrapped;
    }
    NSString *storageRoot = [constants[@"storageRootPath"] isKindOfClass:[NSString class]]
        ? constants[@"storageRootPath"] : nil;
    NSString *distRoot = [constants[@"distRootPath"] isKindOfClass:[NSString class]]
        ? constants[@"distRootPath"] : nil;
    if (storageRoot.length == 0 || distRoot.length == 0) {
        ValencedLog(@"LocalBackup: plugin paths unavailable: %@", ZQLDescribeValue(response));
        return;
    }
    _storageRootPath = ZQLCanonicalPath(storageRoot);
    _distRootPath = ZQLCanonicalPath(distRoot);
    // Android roots the background check at dataDir/files, the grandparent of this storage root.
    _filesRootPath = ZQLCanonicalPath(
        [[_storageRootPath stringByDeletingLastPathComponent] stringByDeletingLastPathComponent]);
}

- (void)requirePaths {
    if (_storageRootPath.length == 0 || _distRootPath.length == 0 || _filesRootPath.length == 0)
        ZQLRaise(@"Valenced plugin paths are unavailable");
}

#pragma mark - Lifecycle

- (void)start:(PluginScope *)scope {
    _scope = scope;
    _lock = [NSLock new];
    _sessions = [NSMutableDictionary dictionary];
    _picker = [ZQLBackupDocumentPicker new];
    _picker.scope = scope;

    [self resolvePaths];

    NSString *root = [self archiveRoot];
    [[NSFileManager defaultManager] removeItemAtPath:root error:nil];
    [[NSFileManager defaultManager] createDirectoryAtPath:root
                              withIntermediateDirectories:YES
                                               attributes:nil
                                                    error:nil];

    [self registerMethods];
}

- (void)stop:(PluginScope *)scope {
    for (NSString *name in ZQLMethodNames()) UnregisterNativeMethod(name);
    [_picker stop];

    [_lock lock];
    NSArray<NSString *> *sessions = _sessions.allValues;
    [_sessions removeAllObjects];
    [_lock unlock];
    for (NSString *sessionDir in sessions)
        [[NSFileManager defaultManager] removeItemAtPath:sessionDir error:nil];

    _picker = nil;
    _scope = nil;
}

- (void)registerMethods {
    RegisterNativeMethod(ZQLMethodSaveBackupArchive, ^id(NSArray *args) {
        return [self saveBackupArchive:args];
    });
    RegisterNativeMethod(ZQLMethodPickBackupArchive, ^id(NSArray *args) {
        return [self pickBackupArchive:args];
    });
    RegisterNativeMethod(ZQLMethodApplyBackupArchive, ^id(NSArray *args) {
        return [self applyBackupArchive:args];
    });
    RegisterNativeMethod(ZQLMethodRestoreUpdatePreferences, ^id(NSArray *args) {
        return [self restoreUpdatePreferences:args];
    });
    RegisterNativeMethod(ZQLMethodFinishBackupArchive, ^id(NSArray *args) {
        return [self finishBackupArchive:args];
    });
}

#pragma mark - Sessions

- (NSString *)sessionForToken:(NSString *)token {
    [_lock lock];
    NSString *sessionDir = _sessions[token];
    [_lock unlock];
    if (!sessionDir) ZQLRaise(@"Backup import session expired");
    return sessionDir;
}

#pragma mark - Methods

- (id)saveBackupArchive:(NSArray *)args {
    NSString *fileName = ZQLArgString(args, 0, @"fileName");
    NSString *contents = ZQLArgString(args, 1, @"contents");
    NSString *backgroundPath = ZQLArgStringOrNull(args, 2);

    BOOL named = [fileName.lowercaseString hasSuffix:@".zip"] &&
        [fileName rangeOfString:@"/"].location == NSNotFound;
    if (!named) ZQLRaise(@"Choose a valid ZIP file name");

    [self requirePaths];
    NSString *exportDir = [[self archiveRoot] stringByAppendingPathComponent:
                           [NSString stringWithFormat:@"export-%@", [[NSUUID UUID] UUIDString]]];
    NSString *zipPath = [exportDir stringByAppendingPathComponent:fileName];
    @try {
        ZQLBackupArchiveWrite(zipPath, contents, backgroundPath,
                              _storageRootPath, _distRootPath, _filesRootPath);
        return @([_picker exportFileAtPath:zipPath]);
    } @finally {
        [[NSFileManager defaultManager] removeItemAtPath:exportDir error:nil];
    }
}

- (id)pickBackupArchive:(NSArray *)args {
    (void)args;
    NSString *root = [self archiveRoot];
    NSString *token = [[NSUUID UUID] UUIDString];
    NSString *sessionDir = [root stringByAppendingPathComponent:token];
    NSString *staging = [root stringByAppendingPathComponent:
                         [NSString stringWithFormat:@".pick-%@.zip", token]];

    NSString *picked = [_picker openFileToPath:staging];
    if (!picked) return nil;

    @try {
        NSString *contents = ZQLBackupArchiveRead(staging, sessionDir);
        [_lock lock];
        _sessions[token] = sessionDir;
        [_lock unlock];
        return @{@"token": token, @"contents": contents};
    } @catch (NSException *exception) {
        [[NSFileManager defaultManager] removeItemAtPath:sessionDir error:nil];
        @throw;
    } @finally {
        [[NSFileManager defaultManager] removeItemAtPath:staging error:nil];
    }
}

- (id)applyBackupArchive:(NSArray *)args {
    NSString *token = ZQLArgString(args, 0, @"token");
    NSArray<NSString *> *pluginIds = ZQLArgStringArray(args, 1, @"pluginIds");
    NSArray<NSString *> *pluginDataIds = ZQLArgStringArray(args, 2, @"pluginDataIds");
    BOOL includeBackground = ZQLArgBool(args, 3, @"includeBackground");

    NSString *sessionDir = [self sessionForToken:token];
    [self requirePaths];

    NSArray<NSString *> *installed = ZQLBackupPluginsRestore(sessionDir, _distRootPath, pluginIds);
    NSDictionary *backup = ZQLReadJSONObjectFile([sessionDir stringByAppendingPathComponent:ZQLBackupEntry]);
    NSArray<NSString *> *pluginData =
        ZQLBackupPluginDataRestore(sessionDir, backup, pluginDataIds, _storageRootPath);

    id backgroundPath = [NSNull null];
    if (includeBackground) {
        NSString *background = [sessionDir stringByAppendingPathComponent:ZQLBackupBackgroundEntry];
        if (!ZQLIsRegularFile(background))
            ZQLRaise(@"Backup ZIP is missing its background image");
        backgroundPath = background;
    }
    return @{
        @"plugins": installed,
        @"pluginData": pluginData,
        @"backgroundPath": backgroundPath,
    };
}

- (id)restoreUpdatePreferences:(NSArray *)args {
    NSString *token = ZQLArgString(args, 0, @"token");
    NSArray<NSString *> *pluginIds = ZQLArgStringArray(args, 1, @"pluginIds");
    NSString *sessionDir = [self sessionForToken:token];
    return ZQLBackupPluginsRestoreUpdatePreferences(sessionDir, pluginIds);
}

- (id)finishBackupArchive:(NSArray *)args {
    NSString *token = ZQLArgString(args, 0, @"token");
    [_lock lock];
    NSString *sessionDir = _sessions[token];
    if (sessionDir) [_sessions removeObjectForKey:token];
    [_lock unlock];
    if (sessionDir) [[NSFileManager defaultManager] removeItemAtPath:sessionDir error:nil];
    return nil;
}

@end

extern "C" __attribute__((visibility("default"))) id<Plugin> ValencedPluginMain(void) {
    return [[ZQLBackupPlugin alloc] init];
}
