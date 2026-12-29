#pragma once

#import <Foundation/Foundation.h>
#import "Plugin.h"

NS_ASSUME_NONNULL_BEGIN

/**
 * Blocking document picker. Each call presents on the main queue and waits on the calling
 * thread until the user picks, cancels, or the plugin stops. Raises when a picker is open.
 */
@interface ZQLBackupDocumentPicker : NSObject

/** Scope supplying the presenting view controller. */
@property (nonatomic, strong, nullable) PluginScope *scope;

/** Presents the export sheet for a local file. Returns NO when the user cancels. */
- (BOOL)exportFileAtPath:(NSString *)path;

/** Presents the open sheet and copies the pick to `destination`. Returns nil on cancel. */
- (nullable NSString *)openFileToPath:(NSString *)destination;

/** Releases a waiting call as cancelled and dismisses the picker. */
- (void)stop;

@end

NS_ASSUME_NONNULL_END
