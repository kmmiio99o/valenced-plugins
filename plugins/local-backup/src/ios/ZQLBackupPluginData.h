#pragma once

#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

/** One declared plugin data asset on disk. */
@interface ZQLPluginDataFile : NSObject
@property (nonatomic, copy) NSString *pluginId;
@property (nonatomic, copy) NSString *relativePath;
@property (nonatomic, copy) NSString *path;
@end

/** Ports BackupPluginData.files: every declared asset must exist under the storage root. */
NSArray<ZQLPluginDataFile *> *ZQLBackupPluginDataFiles(NSDictionary *backup, NSString *storageRootPath);

/** Ports BackupPluginData.restore. Returns the restored plugin ids. */
NSArray<NSString *> *ZQLBackupPluginDataRestore(NSString *sessionDir,
                                                NSDictionary *backup,
                                                NSArray<NSString *> *pluginIds,
                                                NSString *storageRootPath);

NS_ASSUME_NONNULL_END
