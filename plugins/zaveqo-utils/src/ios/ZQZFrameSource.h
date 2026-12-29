#pragma once

#import <CoreGraphics/CoreGraphics.h>
#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

/**
 * Decodes video frames at requested timestamps and scales them into a fixed
 * size bitmap. Mirrors Android's Mp4FrameSource plus SurfaceFrameReader.
 */
@interface ZQZFrameSource : NSObject

/** Media duration capped at maxDurationUs. */
@property (nonatomic, readonly) long long durationUs;
/** Oriented frame width, rotation baked in. */
@property (nonatomic, readonly) size_t width;
/** Oriented frame height, rotation baked in. */
@property (nonatomic, readonly) size_t height;

/** Opens the video track. Raises when the file has no decodable video track. */
- (instancetype)initWithPath:(NSString *)path maxDurationUs:(long long)maxDurationUs;

/** Output pixel size for a longest-side cap, aspect preserved. */
- (CGSize)outputSizeForMaxSide:(int)maxSide;

/** Allocates the fixed size output bitmap. */
- (void)startWithOutputWidth:(size_t)width height:(size_t)height;

/**
 * Returns the first frame at or after targetUs, scaled into the output
 * bitmap. NULL when the video ends before targetUs — or when the decoder
 * fails, in which case error receives the AVFoundation reason. Caller
 * releases. actualUs receives the frame timestamp in microseconds.
 */
- (CGImageRef _Nullable)copyFrameAtUs:(long long)targetUs
                             actualUs:(long long * _Nullable)actualUs
                                error:(NSError * _Nullable * _Nullable)error;

@end

NS_ASSUME_NONNULL_END
