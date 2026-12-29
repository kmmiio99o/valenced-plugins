#pragma once

#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

/**
 * Ports BackupArchiveReader.read. Extracts `zipPath` into `sessionDir` and returns
 * the raw backup.json contents. Raises with the reason on a rejected archive.
 */
NSString *ZQLBackupArchiveRead(NSString *zipPath, NSString *sessionDir);

NS_ASSUME_NONNULL_END
