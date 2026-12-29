#import "ZQLBackupArchive.h"

#import "Logger.h"

#include <limits.h>
#include <stdlib.h>
#include <string.h>

NSString * const ZQLBackupEntry = @"backup.json";
NSString * const ZQLBackupBackgroundEntry = @"assets/background";
NSString * const ZQLBackupSchema = @"valenced.local-backup";
const int ZQLBackupVersion = 2;
const long long ZQLBackupMaxArchiveBytes = 2LL << 30;
const long long ZQLBackupMaxArchiveEntryBytes = 1LL << 30;
const long long ZQLBackupMaxBackupJsonBytes = 64LL << 20;
const NSInteger ZQLBackupMaxArchiveEntries = 100000;
NSString * const ZQLBackupLegacyThemesPluginId = @"valenced.themes.legacy";

static NSString *const ZQLManifestSerialName = @"app.valenced.plugins.external.ExternalManifest";

void ZQLRaise(NSString *format, ...) {
    va_list args;
    va_start(args, format);
    NSString *reason = [[NSString alloc] initWithFormat:format arguments:args];
    va_end(args);
    [NSException raise:NSInvalidArgumentException format:@"%@", reason];
    __builtin_unreachable();
}

#pragma mark - JSON and files

NSDictionary *ZQLParseJSONObject(NSString *json) {
    NSData *data = [json dataUsingEncoding:NSUTF8StringEncoding];
    NSError *error = nil;
    id parsed = data ? [NSJSONSerialization JSONObjectWithData:data options:0 error:&error] : nil;
    if (!parsed) ZQLRaise(@"Invalid JSON: %@", error.localizedDescription ?: @"unparseable");
    if (![parsed isKindOfClass:[NSDictionary class]])
        ZQLRaise(@"Invalid JSON: expected an object, got %@", [parsed class]);
    return parsed;
}

NSString *ZQLReadTextFile(NSString *path) {
    NSError *error = nil;
    NSString *text = [NSString stringWithContentsOfFile:path encoding:NSUTF8StringEncoding error:&error];
    if (!text) {
        if ([error.domain isEqualToString:NSCocoaErrorDomain] && error.code == NSFileReadNoSuchFileError)
            ZQLRaise(@"%@ (No such file or directory)", path);
        ZQLRaise(@"%@ (%@)", path, error.localizedDescription ?: @"unreadable");
    }
    return text;
}

NSDictionary *ZQLReadJSONObjectFile(NSString *path) {
    return ZQLParseJSONObject(ZQLReadTextFile(path));
}

static id ZQLJSONValue(NSDictionary *dict, NSString *key) {
    id value = dict[key];
    return (value == nil || value == [NSNull null]) ? nil : value;
}

NSDictionary *ZQLOptDictionary(NSDictionary *dict, NSString *key) {
    id value = ZQLJSONValue(dict, key);
    return [value isKindOfClass:[NSDictionary class]] ? value : nil;
}

NSString *ZQLOptString(NSDictionary *dict, NSString *key) {
    id value = ZQLJSONValue(dict, key);
    return [value isKindOfClass:[NSString class]] ? value : nil;
}

int ZQLOptInt(NSDictionary *dict, NSString *key, int fallback) {
    id value = ZQLJSONValue(dict, key);
    if ([value isKindOfClass:[NSNumber class]] && ![value isKindOfClass:[NSNull class]]) {
        if (CFGetTypeID((__bridge CFTypeRef)value) == CFBooleanGetTypeID()) return fallback;
        return [(NSNumber *)value intValue];
    }
    if ([value isKindOfClass:[NSString class]]) {
        NSString *text = (NSString *)value;
        if (text.length == 0) return fallback;
        const char *utf8 = text.UTF8String;
        char *end = NULL;
        long parsed = strtol(utf8, &end, 10);
        if (end && *end == '\0' && parsed >= INT_MIN && parsed <= INT_MAX) return (int)parsed;
    }
    return fallback;
}

BOOL ZQLOptBool(NSDictionary *dict, NSString *key) {
    id value = ZQLJSONValue(dict, key);
    if (!value) return NO;
    if (CFGetTypeID((__bridge CFTypeRef)value) == CFBooleanGetTypeID()) return [(NSNumber *)value boolValue];
    if ([value isKindOfClass:[NSString class]]) {
        NSString *text = (NSString *)value;
        if ([text caseInsensitiveCompare:@"true"] == NSOrderedSame) return YES;
        if ([text caseInsensitiveCompare:@"false"] == NSOrderedSame) return NO;
    }
    return NO;
}

NSDictionary *ZQLPluginEntry(NSDictionary *backup, NSString *pluginId) {
    NSDictionary *plugins = ZQLOptDictionary(backup, @"plugins");
    if (!plugins) ZQLRaise(@"Backup is missing plugin data");
    id plugin = plugins[pluginId];
    if (plugin == nil || plugin == [NSNull null]) ZQLRaise(@"No value for %@", pluginId);
    if (![plugin isKindOfClass:[NSDictionary class]]) ZQLRaise(@"JSONObject[\"%@\"] not a JSONObject", pluginId);
    return plugin;
}

static NSArray *ZQLRequireJSONArray(NSDictionary *parent, NSString *key) {
    id value = parent[key];
    if (value == nil || value == [NSNull null]) ZQLRaise(@"No value for %@", key);
    if (![value isKindOfClass:[NSArray class]]) ZQLRaise(@"JSONObject[\"%@\"] not a JSONArray", key);
    return value;
}

#pragma mark - Paths

NSString *ZQLCanonicalPath(NSString *path) {
    if (path.length == 0) return path;
    NSString *standardized = [path stringByStandardizingPath];
    NSURL *resolved = [[NSURL fileURLWithPath:standardized] URLByResolvingSymlinksInPath];
    return resolved.path.length > 0 ? resolved.path : standardized;
}

NSArray<NSString *> *ZQLPathComponents(NSString *path) {
    NSMutableArray<NSString *> *parts = [[path componentsSeparatedByString:@"/"] mutableCopy];
    while (parts.count > 0 && parts.lastObject.length == 0) [parts removeLastObject];
    return parts;
}

static NSString *ZQLNULString(void) {
    static NSString *value;
    static dispatch_once_t once;
    dispatch_once(&once, ^{
        unichar nul = 0;
        value = [NSString stringWithCharacters:&nul length:1];
    });
    return value;
}

BOOL ZQLIsSafeArchivePath(NSString *path) {
    if (path.length == 0) return NO;
    if ([path hasPrefix:@"/"]) return NO;
    if ([path rangeOfString:@"\\"].location != NSNotFound) return NO;
    if ([path rangeOfString:ZQLNULString()].location != NSNotFound) return NO;
    for (NSString *part in ZQLPathComponents(path)) {
        if (part.length == 0) return NO;
        if ([part isEqualToString:@"."] || [part isEqualToString:@".."]) return NO;
    }
    return YES;
}

BOOL ZQLIsSafePluginId(NSString *pluginId) {
    if (pluginId.length == 0) return NO;
    static NSCharacterSet *rejected;
    static dispatch_once_t once;
    dispatch_once(&once, ^{
        rejected = [[NSCharacterSet characterSetWithCharactersInString:
            @"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-"] invertedSet];
    });
    if ([pluginId rangeOfCharacterFromSet:rejected].location != NSNotFound) return NO;
    if ([pluginId rangeOfString:@".."].location != NSNotFound) return NO;
    if ([pluginId hasPrefix:@"."]) return NO;
    return YES;
}

BOOL ZQLIsUnderDirectory(NSString *path, NSString *directory) {
    if (path.length == 0 || directory.length == 0) return NO;
    return [path hasPrefix:[directory stringByAppendingString:@"/"]];
}

#pragma mark - Version parsing (ports Kotlin Version.parse)

static BOOL ZQLFullMatch(NSString *value, NSString *pattern) {
    static NSCache<NSString *, NSRegularExpression *> *cache;
    static dispatch_once_t once;
    dispatch_once(&once, ^{ cache = [NSCache new]; });
    NSRegularExpression *expression = [cache objectForKey:pattern];
    if (!expression) {
        expression = [NSRegularExpression regularExpressionWithPattern:pattern options:0 error:nil];
        [cache setObject:expression forKey:pattern];
    }
    NSRange all = NSMakeRange(0, value.length);
    NSTextCheckingResult *match = [expression firstMatchInString:value options:0 range:all];
    return match != nil && match.range.location == 0 && match.range.length == value.length;
}

static BOOL ZQLParseSegment(NSString *segment, long long *outValue) {
    if (segment.length == 0) return NO;
    NSUInteger index = 0;
    BOOL negative = NO;
    unichar first = [segment characterAtIndex:0];
    if (first == '-' || first == '+') {
        negative = first == '-';
        index = 1;
        if (segment.length == 1) return NO;
    }
    long long limit = negative ? 2147483648LL : 2147483647LL;
    long long value = 0;
    for (; index < segment.length; index++) {
        unichar digit = [segment characterAtIndex:index];
        if (digit < '0' || digit > '9') return NO;
        long long delta = digit - '0';
        if (value > limit / 10) return NO;
        value *= 10;
        if (value > limit - delta) return NO;
        value += delta;
    }
    *outValue = negative ? -value : value;
    return YES;
}

static void ZQLValidateVersion(NSString *value, BOOL *hasLabel) {
    if (hasLabel) *hasLabel = NO;
    if (value.length == 0) ZQLRaise(@"Version string must not be empty");
    NSRange dash = [value rangeOfString:@"-"];
    NSString *numsPart = value;
    NSString *label = nil;
    if (dash.location != NSNotFound) {
        numsPart = [value substringToIndex:dash.location];
        label = [value substringFromIndex:dash.location + 1];
        if (hasLabel) *hasLabel = YES;
    }
    for (NSString *segment in [numsPart componentsSeparatedByString:@"."]) {
        long long number = 0;
        if (!ZQLParseSegment(segment, &number) || number < 0)
            ZQLRaise(@"Invalid version numeric segment: '%@' in '%@'", segment, value);
    }
    if (label != nil && !ZQLFullMatch(label, @"[a-z0-9]+"))
        ZQLRaise(@"Invalid version label: '%@' in '%@'", label, value);
}

void ZQLValidateVersionString(NSString *value) {
    ZQLValidateVersion(value, NULL);
}

static NSArray<NSString *> *ZQLSplitWhitespace(NSString *value) {
    static NSCharacterSet *whitespace;
    static dispatch_once_t once;
    dispatch_once(&once, ^{ whitespace = [NSCharacterSet whitespaceAndNewlineCharacterSet]; });
    NSMutableArray<NSString *> *tokens = [NSMutableArray array];
    NSUInteger length = value.length;
    NSUInteger index = 0;
    while (index < length) {
        while (index < length && [whitespace characterIsMember:[value characterAtIndex:index]]) index++;
        NSUInteger start = index;
        while (index < length && ![whitespace characterIsMember:[value characterAtIndex:index]]) index++;
        if (index > start) [tokens addObject:[value substringWithRange:NSMakeRange(start, index - start)]];
    }
    return tokens;
}

void ZQLValidateVersionRangeString(NSString *value) {
    NSString *trimmed = [value stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
    if ([trimmed isEqualToString:@"*"]) return;
    NSArray<NSString *> *tokens = ZQLSplitWhitespace(trimmed);
    if (tokens.count == 0 || tokens.firstObject.length == 0) ZQLRaise(@"Version range must not be empty");
    for (NSString *token in tokens) {
        NSString *op = nil;
        for (NSString *candidate in @[@"<=", @">=", @"<", @">", @"="]) {
            if ([token hasPrefix:candidate]) {
                op = candidate;
                break;
            }
        }
        if (!op) ZQLRaise(@"Invalid version range bound: '%@' in '%@'", token, value);
        BOOL labeled = NO;
        ZQLValidateVersion([token substringFromIndex:op.length], &labeled);
        if (labeled) ZQLRaise(@"Version range bounds must not be labeled: '%@' in '%@'", token, value);
    }
}

#pragma mark - Backup header

void ZQLValidateBackupHeader(NSDictionary *backup) {
    NSString *schema = ZQLOptString(backup, @"schema");
    int version = ZQLOptInt(backup, @"version", -1);
    BOOL supported = version == 1 || version == ZQLBackupVersion;
    if (!([schema isEqualToString:ZQLBackupSchema] && supported))
        ZQLRaise(@"Unsupported local backup format");
}

static NSDictionary<NSString *, NSArray<NSString *> *> *ZQLPluginDataAssetsMap(NSDictionary *backup) {
    NSDictionary *plugins = ZQLOptDictionary(backup, @"plugins");
    if (!plugins) ZQLRaise(@"Backup is missing plugin data");
    NSMutableDictionary<NSString *, NSArray<NSString *> *> *result = [NSMutableDictionary dictionary];
    NSArray<NSString *> *ids = [plugins.allKeys sortedArrayUsingSelector:@selector(compare:)];
    for (NSString *pluginId in ids) {
        NSDictionary *plugin = ZQLPluginEntry(backup, pluginId);
        if (!ZQLJSONValue(plugin, @"assets")) continue;
        if (![pluginId isEqualToString:ZQLBackupLegacyThemesPluginId])
            ZQLRaise(@"Unsupported plugin data assets: %@", pluginId);
        if (ZQLOptInt(backup, @"version", -1) < ZQLBackupVersion)
            ZQLRaise(@"Plugin data assets require backup version %d", ZQLBackupVersion);
        NSArray *assets = ZQLRequireJSONArray(plugin, @"assets");
        NSMutableArray<NSString *> *paths = [NSMutableArray arrayWithCapacity:assets.count];
        for (id entry in assets) {
            if (![entry isKindOfClass:[NSString class]])
                ZQLRaise(@"Assets for %@ must be strings", pluginId);
            NSString *path = (NSString *)entry;
            if (![path hasPrefix:@"fonts/"] || !ZQLIsSafeArchivePath(path))
                ZQLRaise(@"Invalid Legacy Themes asset path: %@", path);
            [paths addObject:path];
        }
        if (!ZQLAllDistinct(paths)) ZQLRaise(@"Duplicate Legacy Themes asset path");
        result[pluginId] = paths;
    }
    return result;
}

NSArray<NSString *> *ZQLEmbeddedPluginIds(NSDictionary *backup) {
    NSDictionary *plugins = ZQLOptDictionary(backup, @"plugins");
    if (!plugins) ZQLRaise(@"Backup is missing plugin data");
    NSMutableArray<NSString *> *ids = [NSMutableArray array];
    for (NSString *pluginId in [plugins.allKeys sortedArrayUsingSelector:@selector(compare:)]) {
        id plugin = plugins[pluginId];
        if (![plugin isKindOfClass:[NSDictionary class]]) continue;
        if (!ZQLOptBool((NSDictionary *)plugin, @"binary")) continue;
        if (!ZQLIsSafePluginId(pluginId)) ZQLRaise(@"Invalid embedded plugin ID: %@", pluginId);
        NSDictionary *source = ZQLOptDictionary((NSDictionary *)plugin, @"source");
        id repo = source ? ZQLJSONValue(source, @"repo") : nil;
        if (!source || (repo != nil && repo != [NSNull null]))
            ZQLRaise(@"Only sideloaded plugins can contain embedded code");
        [ids addObject:pluginId];
    }
    return ids;
}

NSDictionary<NSString *, NSArray<NSString *> *> *ZQLPluginDataAssets(NSDictionary *backup) {
    return ZQLPluginDataAssetsMap(backup);
}

NSSet<NSString *> *ZQLPluginDataEntries(NSDictionary *backup) {
    NSMutableSet<NSString *> *entries = [NSMutableSet set];
    [ZQLPluginDataAssetsMap(backup) enumerateKeysAndObjectsUsingBlock:^(NSString *pluginId, NSArray<NSString *> *paths, BOOL *stop) {
        for (NSString *path in paths) [entries addObject:[NSString stringWithFormat:@"plugin-data/%@/%@", pluginId, path]];
    }];
    return entries;
}

BOOL ZQLHasBackground(NSDictionary *backup) {
    NSDictionary *appearance = ZQLOptDictionary(backup, @"appearance");
    NSDictionary *themes = appearance ? ZQLOptDictionary(appearance, @"themes") : nil;
    NSDictionary *background = themes ? ZQLOptDictionary(themes, @"background") : nil;
    NSString *archivePath = background ? ZQLOptString(background, @"archivePath") : nil;
    return [archivePath isEqualToString:ZQLBackupBackgroundEntry];
}

BOOL ZQLAllDistinct(NSArray<NSString *> *values) {
    return [NSSet setWithArray:values].count == values.count;
}

#pragma mark - Embedded plugin manifest

static id ZQLManifestField(NSDictionary *manifest, NSString *field, BOOL required) {
    id value = ZQLJSONValue(manifest, field);
    if (!value) {
        if (required)
            ZQLRaise(@"Field '%@' is required for type with serial name '%@', but it was missing",
                     field, ZQLManifestSerialName);
        return nil;
    }
    return value;
}

static NSString *ZQLManifestString(NSDictionary *manifest, NSString *field, BOOL required) {
    id value = ZQLManifestField(manifest, field, required);
    if (!value) return nil;
    if (![value isKindOfClass:[NSString class]])
        ZQLRaise(@"Field '%@' has the wrong type in %@", field, ZQLManifestSerialName);
    return value;
}

static void ZQLManifestOptionalString(NSDictionary *manifest, NSString *field) {
    id value = ZQLManifestField(manifest, field, NO);
    if (value && ![value isKindOfClass:[NSString class]])
        ZQLRaise(@"Field '%@' has the wrong type in %@", field, ZQLManifestSerialName);
}

static NSDictionary *ZQLManifestObject(NSDictionary *manifest, NSString *field) {
    id value = ZQLManifestField(manifest, field, NO);
    if (!value) return nil;
    if (![value isKindOfClass:[NSDictionary class]])
        ZQLRaise(@"Field '%@' has the wrong type in %@", field, ZQLManifestSerialName);
    return value;
}

static void ZQLValidateDependencies(NSDictionary *manifest) {
    id value = ZQLManifestField(manifest, @"dependencies", NO);
    if (!value) return;
    if (![value isKindOfClass:[NSDictionary class]])
        ZQLRaise(@"Field 'dependencies' has the wrong type in %@", ZQLManifestSerialName);
    NSDictionary *dependencies = value;
    for (NSString *dependencyId in dependencies) {
        id raw = dependencies[dependencyId];
        if (![raw isKindOfClass:[NSDictionary class]])
            ZQLRaise(@"Field 'dependencies' has the wrong type in %@", ZQLManifestSerialName);
        NSDictionary *dependency = raw;
        id version = ZQLJSONValue(dependency, @"version");
        if (version && ![version isKindOfClass:[NSString class]])
            ZQLRaise(@"Field 'version' has the wrong type in %@", ZQLManifestSerialName);
        id optional = ZQLJSONValue(dependency, @"optional");
        if (optional && CFGetTypeID((__bridge CFTypeRef)optional) != CFBooleanGetTypeID())
            ZQLRaise(@"Field 'optional' has the wrong type in %@", ZQLManifestSerialName);
    }
}

static void ZQLValidateContributors(NSDictionary *manifest) {
    id value = ZQLManifestField(manifest, @"contributors", NO);
    if (!value) return;
    if (![value isKindOfClass:[NSArray class]])
        ZQLRaise(@"Field 'contributors' has the wrong type in %@", ZQLManifestSerialName);
    for (id entry in (NSArray *)value) {
        if (![entry isKindOfClass:[NSString class]])
            ZQLRaise(@"Field 'contributors' has the wrong type in %@", ZQLManifestSerialName);
    }
}

static void ZQLValidateDist(NSDictionary *manifest) {
    NSDictionary *dist = ZQLManifestObject(manifest, @"dist");
    if (!dist) return;
    ZQLManifestOptionalString(dist, @"script");
    NSDictionary *android = ZQLManifestObject(dist, @"android");
    if (android) {
        if (!ZQLManifestString(android, @"path", YES) || !ZQLManifestString(android, @"class", YES)) return;
    }
    NSDictionary *ios = ZQLManifestObject(dist, @"ios");
    if (ios) ZQLManifestString(ios, @"path", YES);
}

static void ZQLValidateManifestRules(NSDictionary *manifest) {
    NSString *pluginId = ZQLManifestString(manifest, @"id", YES);
    id format = ZQLManifestField(manifest, @"format", YES);
    if (CFGetTypeID((__bridge CFTypeRef)format) == CFBooleanGetTypeID() || ![format isKindOfClass:[NSNumber class]])
        ZQLRaise(@"Field 'format' has the wrong type in %@", ZQLManifestSerialName);
    int formatValue = [(NSNumber *)format intValue];
    if (formatValue != 1)
        ZQLRaise(@"Plugin '%@' has unsupported manifest format %d (supported: 1)", pluginId, formatValue);
    if (!ZQLIsSafePluginId(pluginId)) ZQLRaise(@"Invalid plugin ID: %@", pluginId);
    NSString *version = ZQLManifestString(manifest, @"version", YES);
    ZQLValidateVersionString(version);

    NSDictionary *dependencies = ZQLManifestObject(manifest, @"dependencies") ?: @{};
    for (NSString *reservedId in @[@"valenced.api", @"discord"]) {
        if (!dependencies[reservedId])
            ZQLRaise(@"Plugin '%@' does not declare the mandatory '%@' dependency", pluginId, reservedId);
    }
    for (NSString *dependencyId in dependencies) {
        if (!ZQLIsSafePluginId(dependencyId)) ZQLRaise(@"Invalid plugin ID: %@", dependencyId);
        NSDictionary *dependency = dependencies[dependencyId];
        NSString *range = ZQLOptString(dependency, @"version");
        if (range) ZQLValidateVersionRangeString(range);
        if (ZQLOptBool(dependency, @"optional") &&
            ([dependencyId isEqualToString:@"valenced.api"] || [dependencyId isEqualToString:@"discord"]))
            ZQLRaise(@"Plugin '%@': the '%@' dependency cannot be optional", pluginId, dependencyId);
    }
}

void ZQLValidateEmbeddedPlugin(NSString *dir, NSString *pluginId, NSDictionary *backupPlugin) {
    NSString *manifestPath = [dir stringByAppendingPathComponent:@"manifest.json"];
    BOOL isDirectory = NO;
    if (![[NSFileManager defaultManager] fileExistsAtPath:manifestPath isDirectory:&isDirectory] || isDirectory)
        ZQLRaise(@"Embedded plugin \"%@\" has no manifest.json", pluginId);

    NSDictionary *manifest = ZQLReadJSONObjectFile(manifestPath);
    ZQLManifestString(manifest, @"name", YES);
    ZQLManifestOptionalString(manifest, @"description");
    ZQLManifestOptionalString(manifest, @"author");
    ZQLManifestOptionalString(manifest, @"icon");
    ZQLValidateContributors(manifest);
    ZQLValidateDependencies(manifest);
    ZQLValidateDist(manifest);
    ZQLValidateManifestRules(manifest);

    NSString *manifestId = manifest[@"id"];
    NSString *version = manifest[@"version"];
    NSString *backupVersion = ZQLOptString(backupPlugin, @"version");
    if (!([manifestId isEqualToString:pluginId] && (backupVersion != nil && [version isEqualToString:backupVersion])))
        ZQLRaise(@"Embedded plugin \"%@\" does not match backup.json", pluginId);
}
