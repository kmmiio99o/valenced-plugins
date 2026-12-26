#pragma once

#include <cstdint>
#include <cstdio>
#include <vector>

class GifEncoder {
public:
	GifEncoder(const char* path, int width, int height);
	~GifEncoder();

	bool isOpen() const;
	bool addFrame(
		const uint8_t* rgba,
		int stride,
		int64_t timestampMs,
		bool flipVertical = false
	);
	bool finish(int64_t endTimestampMs);

private:
	bool writeFrame(const uint8_t* rgba, int stride, uint16_t delayCs);
	bool writeByte(uint8_t byte);
	bool writeBytes(const uint8_t* bytes, size_t count);

	FILE* file_ = nullptr;
	int width_;
	int height_;
	int64_t pendingTimestampMs_ = 0;
	bool hasPendingFrame_ = false;
	bool failed_ = false;
	std::vector<uint8_t> pendingFrame_;
};
