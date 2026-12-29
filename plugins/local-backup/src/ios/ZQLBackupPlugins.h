#pragma once

#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

/**
 * Ports BackupPlugins.restore. Installs the staged plugin trees into the dist root,
 * then records their held flags. Returns the restored plugin ids.
 */
NSArray<NSString *> *ZQLBackupPluginsRestore(NSString *sessionDir,
                                             NSString *distRootPath,
                                             NSArray<NSString *> *pluginIds);

/** Ports BackupPlugins.restoreUpdatePreferences. Returns the plugin ids. */
NSArray<NSString *> *ZQLBackupPluginsRestoreUpdatePreferences(NSString *sessionDir,
                                                              NSArray<NSString *> *pluginIds);

NS_ASSUME_NONNULL_END
