#import "ZQZGifPlugin.h"

#import "Bridge.h"
#import "Logger.h"
#import "ZQZMp4ToGifConverter.h"

NS_ASSUME_NONNULL_BEGIN

static NSString *const ZQZConvertMethod = @"dev.zaveqo.zaveqo-utils.convertMp4ToGif";
static NSString *const ZQZSupportedMethod = @"dev.zaveqo.zaveqo-utils.mp4ToGifSupported";

@implementation ZQZGifPlugin

- (void)start:(PluginScope *)scope {
    // Reaching this handler means the dylib loaded, so the device supports
    // conversion. A dylib that fails to load leaves the method unregistered
    // and JS reports the feature as unsupported.
    RegisterNativeMethod(ZQZSupportedMethod, ^id(NSArray *args) {
        return @YES;
    });
    RegisterNativeMethod(ZQZConvertMethod, ^id(NSArray *args) {
        NSString * _Nullable uri = argString(args, 0, nil);
        NSString * _Nullable filename = argString(args, 1, nil);
        NSString * _Nullable optionsJson = argString(args, 2, nil);
        if (!uri || !filename || !optionsJson) {
            ValencedLog(@"Mp4ToGif: expects uri, filename and options strings");
            return @{@"error": @"Invalid argument"};
        }
        // The handler runs as guest code under ShelledRuntime, so an exception
        // that escapes it unwinds across shelled's frames and aborts the
        // process instead of reaching the host-side @try in
        // callBridgeMethodHelper. Catch here and return the same {"error"}
        // shape the host @catch would have produced; JS callNativeMethod
        // turns it into a rejected promise.
        @try {
            return ZQZConvertMp4ToGif(uri, filename, optionsJson);
        } @catch (NSException *exception) {
            NSString *reason = exception.reason ?: @"Unknown Objective-C exception";
            ValencedLog(@"Mp4ToGif: conversion failed: %@", reason);
            return @{@"error": reason};
        }
    });
}

- (void)stop:(PluginScope *)scope {
    UnregisterNativeMethod(ZQZConvertMethod);
    UnregisterNativeMethod(ZQZSupportedMethod);
}

@end

extern "C" __attribute__((visibility("default"))) id<Plugin> ValencedPluginMain(void) {
    return [[ZQZGifPlugin alloc] init];
}

NS_ASSUME_NONNULL_END
