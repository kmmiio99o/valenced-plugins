#import "ZQZMp4ToGifConverter.h"

#import "Logger.h"
#import "ZQZFrameSource.h"
#import "ZQZGifEncoder.h"

NS_ASSUME_NONNULL_BEGIN

static NSString *const ZQZSizeExceededName = @"ZQZGifSizeLimitExceeded";
static NSString *const ZQZOutputSubdirectory = @"zaveqo-utils/mp4-to-gif";

typedef struct {
    int fps;
    int maxSide;
    int maxDurationSeconds;
    int maxFileSizeMb;
} ZQZMp4ToGifOptions;

typedef struct {
    int fps;
    int maxSide;
} ZQZOutputQuality;

static void ZQZFail(NSString *message) __attribute__((noreturn));

static void ZQZFail(NSString *message) {
    ValencedLog(@"Mp4ToGif: %@", message);
    [NSException raise:NSInvalidArgumentException format:@"%@", message];
    __builtin_unreachable();
}

static void ZQZFailSizeExceeded(int limitMb) __attribute__((noreturn));

static void ZQZFailSizeExceeded(int limitMb) {
    NSString *message = [NSString stringWithFormat:@"The GIF exceeds the %d MB size limit", limitMb];
    [NSException raise:ZQZSizeExceededName format:@"%@", message];
    __builtin_unreachable();
}

static int ZQZRequireInt(NSDictionary *values, NSString *key, int min, int max) {
    id value = values[key];
    if (![value isKindOfClass:[NSNumber class]] || [value intValue] < min || [value intValue] > max) {
        ZQZFail([NSString stringWithFormat:@"%@ must be an integer between %d and %d", key, min, max]);
    }
    return [value intValue];
}

static ZQZMp4ToGifOptions ZQZParseOptions(NSString *json) {
    NSData *data = [json dataUsingEncoding:NSUTF8StringEncoding];
    id _Nullable parsed = data ? [NSJSONSerialization JSONObjectWithData:data options:0 error:NULL] : nil;
    if (![parsed isKindOfClass:[NSDictionary class]]) {
        ZQZFail(@"Invalid conversion options");
    }
    NSDictionary *values = parsed;
    ZQZMp4ToGifOptions options;
    options.fps = ZQZRequireInt(values, @"fps", 5, 30);
    options.maxSide = ZQZRequireInt(values, @"maxSide", 160, 640);
    options.maxDurationSeconds = ZQZRequireInt(values, @"maxDurationSeconds", 2, 15);
    options.maxFileSizeMb = ZQZRequireInt(values, @"maxFileSizeMb", 1, 16);
    return options;
}

/** Steps quality down one notch. NO once both floors are reached. */
static BOOL ZQZQualityLower(ZQZOutputQuality *quality) {
    int fps = MAX(quality->fps * 3 / 4, 5);
    int maxSide = MAX(quality->maxSide * 3 / 4, 160);
    if (fps == quality->fps && maxSide == quality->maxSide) return NO;
    quality->fps = fps;
    quality->maxSide = maxSide;
    return YES;
}

static NSString * _Nullable ZQZURIScheme(NSString *uri) {
    NSRange delimiter = [uri rangeOfString:@"://"];
    if (delimiter.location == NSNotFound || delimiter.location == 0) return nil;
    return [[uri substringToIndex:delimiter.location] lowercaseString];
}

static NSString *ZQZPathFromURI(NSString *uri) {
    if ([uri hasPrefix:@"file://"]) {
        NSURL *url = [NSURL URLWithString:uri];
        if (url.path.length) return url.path;
        NSString *remainder = [uri substringFromIndex:[@"file://" length]];
        NSString *decoded = remainder.stringByRemovingPercentEncoding;
        return decoded.length ? decoded : remainder;
    }
    return uri;
}

/** Android's Mp4ToGifConverter.safeBaseName, ported verbatim. */
static NSString *ZQZSafeBaseName(NSString *sourceName) {
    NSString *base = sourceName;
    NSRange slash = [base rangeOfString:@"/" options:NSBackwardsSearch];
    if (slash.location != NSNotFound) base = [base substringFromIndex:NSMaxRange(slash)];
    NSRange dot = [base rangeOfString:@"." options:NSBackwardsSearch];
    if (dot.location != NSNotFound) base = [base substringToIndex:dot.location];

    NSCharacterSet *allowed = [NSCharacterSet characterSetWithCharactersInString:
        @"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 _.-"];
    NSMutableString *result = [NSMutableString stringWithCapacity:base.length];
    for (NSUInteger index = 0; index < base.length; index++) {
        unichar unit = [base characterAtIndex:index];
        if ([allowed characterIsMember:unit]) {
            [result appendFormat:@"%C", unit];
        } else {
            [result appendString:@"_"];
        }
    }

    NSString *trimmed = [result stringByTrimmingCharactersInSet:
        [NSCharacterSet whitespaceAndNewlineCharacterSet]];
    if (trimmed.length > 80) trimmed = [trimmed substringToIndex:80];
    return trimmed.length ? trimmed : @"converted";
}

static NSDictionary *ZQZEncodeAttempt(NSString *sourcePath,
                                      NSString *sourceName,
                                      NSString *outputPath,
                                      ZQZMp4ToGifOptions options,
                                      ZQZOutputQuality quality,
                                      unsigned long long maxBytes) {
    NSFileManager *fileManager = [NSFileManager defaultManager];
    [fileManager removeItemAtPath:outputPath error:nil];

    ZQZFrameSource *source = [[ZQZFrameSource alloc]
        initWithPath:sourcePath
        maxDurationUs:options.maxDurationSeconds * 1000000LL];
    CGSize outputSize = [source outputSizeForMaxSide:quality.maxSide];
    size_t outputWidth = (size_t)outputSize.width;
    size_t outputHeight = (size_t)outputSize.height;
    [source startWithOutputWidth:outputWidth height:outputHeight];

    long long frameIntervalUs = 1000000LL / quality.fps;
    ZQZGifEncoder *encoder = [[ZQZGifEncoder alloc] initWithPath:outputPath
                                                          width:outputWidth
                                                         height:outputHeight];
    if (!encoder) ZQZFail(@"Unable to start the GIF encoder");

    long long frameIndex = 0;
    @try {
        while (frameIndex * frameIntervalUs < source.durationUs) {
            long long targetUs = frameIndex * frameIntervalUs;
            long long actualUs = 0;
            NSError * _Nullable decodeError = nil;
            CGImageRef frame = [source copyFrameAtUs:targetUs actualUs:&actualUs error:&decodeError];
            if (!frame) {
                if (decodeError) {
                    // The file passed validation but the decoder refused it —
                    // surface an explicit capability error instead of silently
                    // returning a truncated (or empty) GIF.
                    ZQZFail(@"Video conversion is not supported on this device");
                }
                break;
            }
            if (actualUs >= source.durationUs) {
                CGImageRelease(frame);
                break;
            }
            if (![encoder addFrame:frame timestampMs:actualUs / 1000]) {
                CGImageRelease(frame);
                ZQZFail(@"The native GIF encoder could not write a video frame");
            }
            CGImageRelease(frame);
            // Android checks the growing file after every frame so an oversized
            // conversion stops early instead of encoding the whole video.
            NSDictionary * _Nullable attributes =
                [fileManager attributesOfItemAtPath:outputPath error:NULL];
            if ([attributes[NSFileSize] unsignedLongLongValue] > maxBytes) {
                ZQZFailSizeExceeded(options.maxFileSizeMb);
            }
            frameIndex++;
        }
    } @catch (NSException *error) {
        [encoder abort];
        @throw error;
    }

    if (frameIndex == 0) {
        [encoder abort];
        ZQZFail(@"The selected video contains no decodable frames");
    }
    if (![encoder finishWithEndTimestampMs:source.durationUs / 1000]) {
        ZQZFail(@"The GIF encoder could not finish the file");
    }

    NSDictionary * _Nullable attributes = [fileManager attributesOfItemAtPath:outputPath error:NULL];
    unsigned long long bytes = [attributes[NSFileSize] unsignedLongLongValue];
    if (bytes > maxBytes) ZQZFailSizeExceeded(options.maxFileSizeMb);
    if (bytes == 0) ZQZFail(@"The GIF encoder produced an empty file");

    return @{
        @"uri": [@"file://" stringByAppendingString:outputPath],
        @"filename": [ZQZSafeBaseName(sourceName) stringByAppendingString:@".gif"],
        @"bytes": @(bytes),
        @"width": @(outputWidth),
        @"height": @(outputHeight),
        @"fps": @(quality.fps),
    };
}

NSDictionary *ZQZConvertMp4ToGif(NSString *uri, NSString *sourceName, NSString *optionsJson) {
    ZQZMp4ToGifOptions options = ZQZParseOptions(optionsJson);

    NSString * _Nullable scheme = ZQZURIScheme(uri);
    BOOL acceptedScheme = [scheme isEqualToString:@"file"] || [scheme isEqualToString:@"content"];
    if (!acceptedScheme && !(scheme == nil && [uri hasPrefix:@"/"])) {
        ZQZFail(@"Choose a video stored on this device");
    }
    if (![[sourceName lowercaseString] hasSuffix:@".mp4"]) {
        ZQZFail(@"Only MP4 videos can be converted");
    }

    NSString *sourcePath = ZQZPathFromURI(uri);

    NSString * _Nullable caches = NSSearchPathForDirectoriesInDomains(
        NSCachesDirectory, NSUserDomainMask, YES).firstObject;
    if (!caches.length) ZQZFail(@"Unable to create temporary GIF output storage");
    NSString *outputDirectory = [caches stringByAppendingPathComponent:ZQZOutputSubdirectory];
    NSFileManager *fileManager = [NSFileManager defaultManager];
    BOOL isDirectory = NO;
    if (![fileManager fileExistsAtPath:outputDirectory isDirectory:&isDirectory] || !isDirectory) {
        NSError * _Nullable error = nil;
        if (![fileManager createDirectoryAtPath:outputDirectory
                    withIntermediateDirectories:YES
                                     attributes:nil
                                          error:&error]) {
            ValencedLog(@"Mp4ToGif: cannot create %@: %@", outputDirectory, error.localizedDescription);
            ZQZFail(@"Unable to create temporary GIF output storage");
        }
    }

    NSString *outputPath = [outputDirectory stringByAppendingPathComponent:
        [NSString stringWithFormat:@"conversion-%@.gif", [NSUUID UUID].UUIDString]];

    unsigned long long maxBytes = (unsigned long long)options.maxFileSizeMb * 1024ULL * 1024ULL;
    ZQZOutputQuality quality = { options.fps, options.maxSide };
    NSDictionary * _Nullable result = nil;
    while (!result) {
        @try {
            result = ZQZEncodeAttempt(sourcePath, sourceName, outputPath, options, quality, maxBytes);
        } @catch (NSException *error) {
            if ([error.name isEqualToString:ZQZSizeExceededName]) {
                if ([fileManager fileExistsAtPath:outputPath] &&
                    ![fileManager removeItemAtPath:outputPath error:NULL]) {
                    ZQZFail(@"Unable to discard the oversized GIF");
                }
                if (!ZQZQualityLower(&quality)) {
                    ZQZFail([NSString stringWithFormat:
                        @"The GIF still exceeds %d MB at the lowest frame rate and resolution. "
                        @"Choose a shorter or less detailed video.", options.maxFileSizeMb]);
                }
            } else {
                [fileManager removeItemAtPath:outputPath error:nil];
                @throw error;
            }
        }
    }
    return result;
}

NS_ASSUME_NONNULL_END
