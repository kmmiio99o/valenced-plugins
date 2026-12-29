#pragma once

#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

/** One central directory record. */
@interface ZQLBackupZipEntry : NSObject
@property (nonatomic, copy) NSString *name;
@property (nonatomic, assign) BOOL isDirectory;
@property (nonatomic, assign) uint16_t flags;
@property (nonatomic, assign) uint16_t method;
@property (nonatomic, assign) uint32_t crc;
@property (nonatomic, assign) unsigned long long compressedSize;
@property (nonatomic, assign) unsigned long long uncompressedSize;
@property (nonatomic, assign) unsigned long long localHeaderOffset;
@end

/**
 * ZIP reader over the central directory. Raises with the reason on a malformed archive.
 * Entries stream to disk so limits hold without buffering whole entries.
 */
@interface ZQLBackupZipReader : NSObject

- (nullable instancetype)initWithPath:(NSString *)path;

@property (nonatomic, readonly) NSArray<ZQLBackupZipEntry *> *entries;

/**
 * Writes one entry to `destination`, enforcing `maxEntry` per entry and `maxTotal`
 * across the archive through `total`, which it updates.
 */
- (void)extractEntry:(ZQLBackupZipEntry *)entry
              toPath:(NSString *)destination
            maxEntry:(unsigned long long)maxEntry
            maxTotal:(unsigned long long)maxTotal
               total:(unsigned long long *)total;

@end

NS_ASSUME_NONNULL_END
