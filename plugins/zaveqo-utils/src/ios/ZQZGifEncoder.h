#pragma once

#import <CoreGraphics/CoreGraphics.h>
#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

/**
 * Bridges decoded video frames into the shared libmp4togif GifEncoder — the
 * same C++ median-cut/LZW encoder the Android plugin ships as libmp4togif.so.
 * Inter-frame delays come from real frame timestamps, exactly like Android.
 */
@interface ZQZGifEncoder : NSObject

/**
 * Opens path for writing at the given pixel size. Returns nil when the file
 * cannot be opened or the size is out of range.
 */
- (nullable instancetype)initWithPath:(NSString *)path
                                width:(size_t)width
                               height:(size_t)height;

/**
 * Encodes one frame. Accepts any standard 8-bpc 24/32-bpp CGImage (provider
 * order is top-down, which is GIF order). timestampMs is the frame's media
 * time; consecutive timestamps become the GIF frame delays. NO when the
 * encoder has failed or the frame layout is unsupported.
 */
- (BOOL)addFrame:(CGImageRef)frame timestampMs:(long long)timestampMs;

/** Writes the pending frame and the trailer. NO when encoding already failed. */
- (BOOL)finishWithEndTimestampMs:(long long)endTimestampMs;

/** Releases the encoder without finishing; the caller removes the partial file. */
- (void)abort;

@end

NS_ASSUME_NONNULL_END
