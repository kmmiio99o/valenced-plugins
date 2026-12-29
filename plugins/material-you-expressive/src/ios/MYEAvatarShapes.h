#pragma once

#import <Foundation/Foundation.h>
#import <UIKit/UIKit.h>

NS_ASSUME_NONNULL_BEGIN

/**
 * iOS port of the Android `AvatarShapes` hook.
 *
 * Discord iOS has no documented avatar view class, so this discovers
 * candidate classes at runtime, swizzles their -layoutSubviews, and masks
 * views into the same lobed "flower" outline the Kotlin side clips with
 * canvas.clipPath / ViewOutlineProvider.
 */
@interface MYEAvatarShapes : NSObject

+ (instancetype)shared;

/** Discovers avatar classes, installs swizzles, starts applying masks. */
- (void)startApplying;

/** Toggles masks live. UIKit work is performed on the main queue. */
- (void)setEnabled:(BOOL)enabled;

/** Current toggle state (AvatarShapes starts enabled). */
@property (nonatomic, assign, getter=isEnabled) BOOL enabled;

/** Restores every view we masked and stops applying new masks. */
- (void)stopAndClear;

@end

NS_ASSUME_NONNULL_END
