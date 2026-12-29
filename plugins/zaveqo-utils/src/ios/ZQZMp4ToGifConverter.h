#pragma once

#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

/**
 * Converts a local MP4 into a GIF under <Caches>/zaveqo-utils/mp4-to-gif/.
 * Returns the JSON shaped result dict. Raises an NSException carrying the
 * Android error message when the conversion fails.
 */
NSDictionary *ZQZConvertMp4ToGif(NSString *uri, NSString *sourceName, NSString *optionsJson);

NS_ASSUME_NONNULL_END
