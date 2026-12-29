#pragma once

#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

extern NSString * const ZQLBackupEntry;
extern NSString * const ZQLBackupBackgroundEntry;
extern NSString * const ZQLBackupSchema;
extern const int ZQLBackupVersion;
extern const long long ZQLBackupMaxArchiveBytes;
extern const long long ZQLBackupMaxArchiveEntryBytes;
extern const long long ZQLBackupMaxBackupJsonBytes;
extern const NSInteger ZQLBackupMaxArchiveEntries;
extern NSString * const ZQLBackupLegacyThemesPluginId;

/** Raises an NSInvalidArgumentException carrying `format` as the reason. */
void ZQLRaise(NSString *format, ...) __attribute__((noreturn, format(__NSString__, 1, 2)));

/** Parses `json` as a JSON object, or raises with the parse error. */
NSDictionary *ZQLParseJSONObject(NSString *json);

/** Reads `path` as UTF-8 text, or raises. */
NSString *ZQLReadTextFile(NSString *path);

/** Reads `path` as a UTF-8 JSON object file, or raises. */
NSDictionary *ZQLReadJSONObjectFile(NSString *path);

/** Java String.split('/') semantics: keeps every component, trailing empties included. */
NSArray<NSString *> *ZQLPathComponents(NSString *path);

/** Resolves symlinks and dot components. Every side of a prefix check passes through this. */
NSString *ZQLCanonicalPath(NSString *path);

BOOL ZQLIsSafeArchivePath(NSString *path);
BOOL ZQLIsSafePluginId(NSString *pluginId);

/** Whether `path` sits directly under `directory`, both canonical. Mirrors Java prefix checks. */
BOOL ZQLIsUnderDirectory(NSString *path, NSString *directory);

/** Raises unless `value` parses as a Version (Kotlin Version.parse rules). */
void ZQLValidateVersionString(NSString *value);

/** Raises unless `value` parses as a VersionRange (Kotlin VersionRange.parse rules). */
void ZQLValidateVersionRangeString(NSString *value);

void ZQLValidateBackupHeader(NSDictionary *backup);
NSArray<NSString *> *ZQLEmbeddedPluginIds(NSDictionary *backup);
NSDictionary<NSString *, NSArray<NSString *> *> *ZQLPluginDataAssets(NSDictionary *backup);
NSSet<NSString *> *ZQLPluginDataEntries(NSDictionary *backup);
BOOL ZQLHasBackground(NSDictionary *backup);
void ZQLValidateEmbeddedPlugin(NSString *dir, NSString *pluginId, NSDictionary *backupPlugin);

/** Returns the plugins[pluginId] object, or raises when the entry is not a JSON object. */
NSDictionary *ZQLPluginEntry(NSDictionary *backup, NSString *pluginId);

NSDictionary * _Nullable ZQLOptDictionary(NSDictionary *dict, NSString *key);
NSString * _Nullable ZQLOptString(NSDictionary *dict, NSString *key);
int ZQLOptInt(NSDictionary *dict, NSString *key, int fallback);
BOOL ZQLOptBool(NSDictionary *dict, NSString *key);

/** Kotlin Collection.distinct() check. */
BOOL ZQLAllDistinct(NSArray<NSString *> *values);

NS_ASSUME_NONNULL_END
