#pragma once

#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

/**
 * Ports BackupArchiveWriter.write. Builds the archive at `zipPath`.
 * Path arguments map Android's `dataDir` layout: `storageRootPath` is the plugin storage root,
 * `distRootPath` the dist root, `filesRootPath` the `files` root that holds the background source.
 */
void ZQLBackupArchiveWrite(NSString *zipPath,
                           NSString *contents,
                           NSString * _Nullable backgroundPath,
                           NSString *storageRootPath,
                           NSString *distRootPath,
                           NSString *filesRootPath);

NS_ASSUME_NONNULL_END
