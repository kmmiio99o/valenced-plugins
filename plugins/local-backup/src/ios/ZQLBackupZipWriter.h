#pragma once

#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

/**
 * CRC32 over a running raw state. Seed with 0xFFFFFFFF, update per chunk,
 * then pass the result through ZQLCrc32Final.
 */
uint32_t ZQLCrc32Update(uint32_t crc, const void *bytes, NSUInteger length);
uint32_t ZQLCrc32Final(uint32_t crc);

/**
 * Minimal ZIP writer. Writes STORED entries with a local header per entry,
 * then patches crc and sizes in place once the entry closes.
 */
@interface ZQLBackupZipWriter : NSObject

/** Creates the file, creating parent directories. Returns nil when the file cannot be created. */
- (nullable instancetype)initWithPath:(NSString *)path;

- (void)beginEntry:(NSString *)name;
- (void)appendData:(NSData *)data;
- (void)appendFile:(NSString *)path;
- (void)endEntry;
- (void)finish;

/** Content bytes written so far, matching Android's running total. */
@property (nonatomic, readonly) unsigned long long contentBytes;

@end

NS_ASSUME_NONNULL_END
