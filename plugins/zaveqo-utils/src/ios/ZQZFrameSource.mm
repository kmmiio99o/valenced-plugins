#import "ZQZFrameSource.h"

#import <AVFoundation/AVFoundation.h>
#import <CoreMedia/CoreMedia.h>

#import "Logger.h"

NS_ASSUME_NONNULL_BEGIN

static void ZQZFail(NSString *message) __attribute__((noreturn));

static void ZQZFail(NSString *message) {
    ValencedLog(@"Mp4ToGif: %@", message);
    [NSException raise:NSInvalidArgumentException format:@"%@", message];
    __builtin_unreachable();
}

@implementation ZQZFrameSource {
    AVAssetImageGenerator *_generator;
    CGContextRef _bitmap;
    size_t _outputWidth;
    size_t _outputHeight;
}

- (instancetype)initWithPath:(NSString *)path maxDurationUs:(long long)maxDurationUs {
    if ((self = [super init])) {
        AVURLAsset *asset = [AVURLAsset URLAssetWithURL:[NSURL fileURLWithPath:path] options:nil];
        AVAssetTrack * _Nullable track = [asset tracksWithMediaType:AVMediaTypeVideo].firstObject;
        if (!track) {
            BOOL exists = [[NSFileManager defaultManager] fileExistsAtPath:path];
            ValencedLog(@"Mp4ToGif: no video track in %@ (file %@)", path,
                        exists ? @"is readable but carries no video track"
                               : @"is missing or unreadable");
            ZQZFail(@"The selected MP4 has no video track");
        }

        CGSize natural = track.naturalSize;
        CGRect sourceRect = CGRectMake(0, 0, natural.width, natural.height);
        CGRect oriented = CGRectApplyAffineTransform(sourceRect, track.preferredTransform);
        _width = (size_t)oriented.size.width;
        _height = (size_t)oriented.size.height;
        if (natural.width <= 0 || natural.height <= 0 || _width == 0 || _height == 0) {
            ZQZFail(@"The selected video has invalid frame dimensions");
        }

        long long mediaDurationUs = 0;
        CMTime duration = track.timeRange.duration;
        if (CMTIME_IS_NUMERIC(duration)) {
            double seconds = CMTimeGetSeconds(duration);
            if (seconds > 0) mediaDurationUs = (long long)(seconds * 1000000.0);
        }
        _durationUs = mediaDurationUs > 0 ? MIN(mediaDurationUs, maxDurationUs) : maxDurationUs;

        _generator = [[AVAssetImageGenerator alloc] initWithAsset:asset];
        _generator.appliesPreferredTrackTransform = YES;
        // First frame at or after the request, matching Android's decoder timing.
        _generator.requestedTimeToleranceBefore = kCMTimeZero;
        _generator.requestedTimeToleranceAfter = kCMTimePositiveInfinity;
        if (!_generator) ZQZFail(@"Video conversion is not supported on this device");
    }
    return self;
}

- (CGSize)outputSizeForMaxSide:(int)maxSide {
    double scale = (double)maxSide / (double)MAX(self.width, self.height);
    if (scale > 1.0) scale = 1.0;
    size_t width = (size_t)((double)self.width * scale);
    size_t height = (size_t)((double)self.height * scale);
    return CGSizeMake(MAX(width, (size_t)1), MAX(height, (size_t)1));
}

- (void)startWithOutputWidth:(size_t)width height:(size_t)height {
    if (_bitmap) {
        CGContextRelease(_bitmap);
        _bitmap = NULL;
    }
    _outputWidth = width;
    _outputHeight = height;
    CGColorSpaceRef colorSpace = CGColorSpaceCreateDeviceRGB();
    _bitmap = CGBitmapContextCreate(NULL, width, height, 8, width * 4, colorSpace,
                                    (CGBitmapInfo)(kCGImageAlphaPremultipliedFirst |
                                                   kCGBitmapByteOrder32Little));
    CGColorSpaceRelease(colorSpace);
    if (!_bitmap) ZQZFail(@"Unable to initialize the video renderer");
}

- (CGImageRef _Nullable)copyFrameAtUs:(long long)targetUs
                             actualUs:(long long * _Nullable)actualUs
                                error:(NSError * _Nullable * _Nullable)error {
    if (error) *error = nil;
    if (!_generator || !_bitmap) ZQZFail(@"Video decoder has not started");

    CMTime actual = kCMTimeInvalid;
    NSError * _Nullable decodeError = nil;
    CGImageRef frame = [_generator copyCGImageAtTime:CMTimeMake(targetUs, 1000000)
                                         actualTime:&actual
                                              error:&decodeError];
    if (!frame) {
        if (decodeError) {
            ValencedLog(@"Mp4ToGif: decoder failed at %lld us: %@", targetUs, decodeError);
            if (error) *error = decodeError;
        }
        return NULL;
    }
    if (actualUs) {
        *actualUs = CMTIME_IS_VALID(actual) ? (long long)(CMTimeGetSeconds(actual) * 1000000.0)
                                            : targetUs;
    }

    CGRect outputRect = CGRectMake(0, 0, _outputWidth, _outputHeight);
    CGContextClearRect(_bitmap, outputRect);
    CGContextDrawImage(_bitmap, outputRect, frame);
    CGImageRelease(frame);
    return CGBitmapContextCreateImage(_bitmap);
}

- (void)dealloc {
    if (_bitmap) CGContextRelease(_bitmap);
}

@end

NS_ASSUME_NONNULL_END
