#import "ZQZGifEncoder.h"

#include <vector>

#include "GifEncoder.h"
#include "Logger.h"

NS_ASSUME_NONNULL_BEGIN

/**
 * Copies a 24/32-bpp, 8-bpc CGImage into RGBA8888 top-down rows.
 *
 * Channel order is derived from the image's bitmap info: the logical component
 * sequence is [A/X,R,G,B] for alpha-first formats and [R,G,B,A/X] for
 * alpha-last ones, and a 32-bit little-endian word stores that sequence
 * reversed. CGImage provider data is scanline order starting at the top row,
 * which is the order GIF frames need.
 */
static BOOL ZQZCopyRGBA(CGImageRef image, uint8_t *dst, size_t width, size_t height) {
    if (!image || !dst || CGImageGetWidth(image) != width || CGImageGetHeight(image) != height) {
        return NO;
    }
    if (CGImageGetBitsPerComponent(image) != 8) return NO;

    size_t bitsPerPixel = CGImageGetBitsPerPixel(image);
    if (bitsPerPixel != 24 && bitsPerPixel != 32) return NO;

    CGDataProviderRef provider = CGImageGetDataProvider(image);
    CFDataRef data = provider ? CGDataProviderCopyData(provider) : NULL;
    if (!data) return NO;

    const uint8_t *bytes = CFDataGetBytePtr(data);
    CFIndex length = CFDataGetLength(data);
    size_t srcBytesPerRow = CGImageGetBytesPerRow(image);
    size_t srcBpp = bitsPerPixel / 8;

    size_t rIndex = 0;
    size_t gIndex = 1;
    size_t bIndex = 2;
    if (srcBpp == 4) {
        CGBitmapInfo bitmapInfo = CGImageGetBitmapInfo(image);
        BOOL isBig = (bitmapInfo & kCGBitmapByteOrderMask) == kCGBitmapByteOrder32Big;
        CGImageAlphaInfo alpha = (CGImageAlphaInfo)(bitmapInfo & kCGBitmapAlphaInfoMask);
        BOOL alphaFirst = alpha == kCGImageAlphaPremultipliedFirst ||
                          alpha == kCGImageAlphaFirst ||
                          alpha == kCGImageAlphaNoneSkipFirst;
        size_t logicalR = alphaFirst ? 1 : 0;
        rIndex = isBig ? logicalR : 3 - logicalR;
        gIndex = isBig ? logicalR + 1 : 3 - (logicalR + 1);
        bIndex = isBig ? logicalR + 2 : 3 - (logicalR + 2);
    }

    BOOL ok = YES;
    for (size_t y = 0; y < height; y++) {
        if ((CFIndex)((y + 1) * srcBytesPerRow) > length) {
            ok = NO;
            break;
        }
        const uint8_t *src = bytes + y * srcBytesPerRow;
        uint8_t *row = dst + y * width * 4;
        if (srcBpp == 3) {
            for (size_t x = 0; x < width; x++) {
                row[x * 4] = src[x * 3];
                row[x * 4 + 1] = src[x * 3 + 1];
                row[x * 4 + 2] = src[x * 3 + 2];
                row[x * 4 + 3] = 0xff;
            }
        } else {
            for (size_t x = 0; x < width; x++) {
                const uint8_t *pixel = src + x * 4;
                row[x * 4] = pixel[rIndex];
                row[x * 4 + 1] = pixel[gIndex];
                row[x * 4 + 2] = pixel[bIndex];
                row[x * 4 + 3] = 0xff;
            }
        }
    }
    CFRelease(data);
    return ok;
}

@implementation ZQZGifEncoder {
    GifEncoder *_encoder;
    size_t _width;
    size_t _height;
    std::vector<uint8_t> _rgba;
}

- (nullable instancetype)initWithPath:(NSString *)path
                                width:(size_t)width
                               height:(size_t)height {
    if ((self = [super init])) {
        _width = width;
        _height = height;
        _rgba.resize(width * height * 4);
        _encoder = new GifEncoder(path.fileSystemRepresentation, (int)width, (int)height);
        if (!_encoder->isOpen()) {
            ValencedLog(@"Mp4ToGif: cannot open GIF output at %@", path);
            delete _encoder;
            _encoder = nullptr;
            return nil;
        }
    }
    return self;
}

- (BOOL)addFrame:(CGImageRef)frame timestampMs:(long long)timestampMs {
    if (!_encoder || !frame) return NO;
    if (!ZQZCopyRGBA(frame, _rgba.data(), _width, _height)) {
        ValencedLog(@"Mp4ToGif: unsupported frame pixel layout");
        return NO;
    }
    // flipVertical stays false: provider rows are already top-down.
    return _encoder->addFrame(_rgba.data(), (int)(_width * 4), (int64_t)timestampMs, false)
        ? YES
        : NO;
}

- (BOOL)finishWithEndTimestampMs:(long long)endTimestampMs {
    if (!_encoder) return NO;
    BOOL written = _encoder->finish((int64_t)endTimestampMs) ? YES : NO;
    delete _encoder;
    _encoder = nullptr;
    return written;
}

- (void)abort {
    delete _encoder;
    _encoder = nullptr;
}

- (void)dealloc {
    delete _encoder;
    _encoder = nullptr;
}

@end

NS_ASSUME_NONNULL_END
