#import "MYEAvatarShapes.h"

#import <Foundation/Foundation.h>

#import "Bridge.h"
#import "Logger.h"
#import "Plugin.h"

NS_ASSUME_NONNULL_BEGIN

static NSString *const kMYEAvatarShapesMethod = @"dev.kmmiio99o.expressive.setAvatarShapes";

@interface MYEPlugin : NSObject <Plugin>
@end

@implementation MYEPlugin

- (void)start:(PluginScope *)scope {
    // Shapes are live from the first frame (AvatarShapes starts with
    // initiallyEnabled = true). Dispatch discovery before registering so a
    // JS setAvatarShapes call can never overtake the initial enable.
    [[MYEAvatarShapes shared] startApplying];

    RegisterNativeMethod(kMYEAvatarShapesMethod, ^id _Nullable (NSArray *args) {
        id value = args.count > 0 ? args[0] : nil;
        if (![value isKindOfClass:[NSNumber class]]) {
            ValencedLog(@"Expressive: setAvatarShapes expects a boolean");
            [NSException raise:NSInvalidArgumentException
                        format:@"setAvatarShapes expects a boolean argument"];
        }
        [[MYEAvatarShapes shared] setEnabled:[(NSNumber *)value boolValue]];
        return nil;
    });
}

- (void)stop:(PluginScope *)scope {
    UnregisterNativeMethod(kMYEAvatarShapesMethod);
    [[MYEAvatarShapes shared] stopAndClear];
}

@end

extern "C" __attribute__((visibility("default"))) id<Plugin> ValencedPluginMain(void) {
    return [[MYEPlugin alloc] init];
}

NS_ASSUME_NONNULL_END
