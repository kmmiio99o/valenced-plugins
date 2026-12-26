#include "GifEncoder.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstring>
#include <iterator>
#include <unordered_map>

namespace {

constexpr int kColorBits = 5;
constexpr int kColorCount = 1 << (kColorBits * 3);
constexpr int kPaletteSize = 256;

struct ColorBin {
	uint32_t count = 0;
	uint64_t red = 0;
	uint64_t green = 0;
	uint64_t blue = 0;
};

struct Color {
	uint8_t red;
	uint8_t green;
	uint8_t blue;
	uint32_t count;
	int bucket;
};

struct ColorBox {
	size_t start;
	size_t end;
	uint64_t weight;
	uint8_t redRange;
	uint8_t greenRange;
	uint8_t blueRange;
};

int colorBucket(uint8_t red, uint8_t green, uint8_t blue) {
	return ((red >> 3) << 10) | ((green >> 3) << 5) | (blue >> 3);
}

bool makeExactPalette(
	const uint8_t* rgba,
	int width,
	int height,
	int stride,
	std::vector<std::array<uint8_t, 3>>& palette,
	std::vector<uint8_t>& indices
) {
	std::unordered_map<uint32_t, uint8_t> colorIndices;
	colorIndices.reserve(kPaletteSize);
	palette.assign(kPaletteSize, {0, 0, 0});
	indices.resize(static_cast<size_t>(width) * height);

	for (int y = 0; y < height; y++) {
		const uint8_t* row = rgba + static_cast<size_t>(y) * stride;
		for (int x = 0; x < width; x++) {
			const uint8_t* pixel = row + static_cast<size_t>(x) * 4;
			const uint32_t color =
				(static_cast<uint32_t>(pixel[0]) << 16) |
				(static_cast<uint32_t>(pixel[1]) << 8) |
				pixel[2];
			auto found = colorIndices.find(color);
			if (found == colorIndices.end()) {
				if (colorIndices.size() == kPaletteSize) return false;
				const auto index = static_cast<uint8_t>(colorIndices.size());
				found = colorIndices.emplace(color, index).first;
				palette[index] = {pixel[0], pixel[1], pixel[2]};
			}
			indices[static_cast<size_t>(y) * width + x] = found->second;
		}
	}
	return true;
}

ColorBox makeBox(const std::vector<Color>& colors, size_t start, size_t end) {
	uint8_t minRed = 255;
	uint8_t minGreen = 255;
	uint8_t minBlue = 255;
	uint8_t maxRed = 0;
	uint8_t maxGreen = 0;
	uint8_t maxBlue = 0;
	uint64_t weight = 0;
	for (size_t i = start; i < end; i++) {
		const auto& color = colors[i];
		minRed = std::min(minRed, color.red);
		minGreen = std::min(minGreen, color.green);
		minBlue = std::min(minBlue, color.blue);
		maxRed = std::max(maxRed, color.red);
		maxGreen = std::max(maxGreen, color.green);
		maxBlue = std::max(maxBlue, color.blue);
		weight += color.count;
	}
	return {
		start,
		end,
		weight,
		static_cast<uint8_t>(maxRed - minRed),
		static_cast<uint8_t>(maxGreen - minGreen),
		static_cast<uint8_t>(maxBlue - minBlue),
	};
}

std::vector<std::array<uint8_t, 3>> makePalette(
	const uint8_t* rgba,
	int width,
	int height,
	int stride,
	std::vector<ColorBin>& bins,
	std::vector<uint8_t>& bucketMap
) {
	bins.assign(kColorCount, {});
	for (int y = 0; y < height; y++) {
		const uint8_t* row = rgba + static_cast<size_t>(y) * stride;
		for (int x = 0; x < width; x++) {
			const uint8_t* pixel = row + static_cast<size_t>(x) * 4;
			auto& bin = bins[colorBucket(pixel[0], pixel[1], pixel[2])];
			bin.count++;
			bin.red += pixel[0];
			bin.green += pixel[1];
			bin.blue += pixel[2];
		}
	}

	std::vector<Color> colors;
	colors.reserve(kColorCount);
	for (int bucket = 0; bucket < kColorCount; bucket++) {
		const auto& bin = bins[bucket];
		if (bin.count == 0) continue;
		colors.push_back({
			static_cast<uint8_t>(bin.red / bin.count),
			static_cast<uint8_t>(bin.green / bin.count),
			static_cast<uint8_t>(bin.blue / bin.count),
			bin.count,
			bucket,
		});
	}

	std::vector<ColorBox> boxes;
	if (!colors.empty()) boxes.push_back(makeBox(colors, 0, colors.size()));
	while (boxes.size() < kPaletteSize) {
		size_t selected = boxes.size();
		double bestScore = 0;
		int selectedChannel = 0;
		for (size_t i = 0; i < boxes.size(); i++) {
			const auto& box = boxes[i];
			if (box.end - box.start < 2) continue;
			const int ranges[] = {box.redRange, box.greenRange, box.blueRange};
			const int channel = static_cast<int>(
				std::max_element(std::begin(ranges), std::end(ranges)) - std::begin(ranges)
			);
			const double score = ranges[channel] * std::sqrt(static_cast<double>(box.weight));
			if (score > bestScore) {
				bestScore = score;
				selected = i;
				selectedChannel = channel;
			}
		}
		if (selected == boxes.size()) break;

		auto box = boxes[selected];
		auto channelValue = [selectedChannel](const Color& color) {
			if (selectedChannel == 0) return color.red;
			if (selectedChannel == 1) return color.green;
			return color.blue;
		};
		std::sort(
			colors.begin() + static_cast<ptrdiff_t>(box.start),
			colors.begin() + static_cast<ptrdiff_t>(box.end),
			[&](const Color& a, const Color& b) {
				return channelValue(a) < channelValue(b);
			}
		);

		const uint64_t halfWeight = (box.weight + 1) / 2;
		uint64_t weight = 0;
		size_t split = box.start + 1;
		for (size_t i = box.start; i < box.end - 1; i++) {
			weight += colors[i].count;
			if (weight >= halfWeight) {
				split = i + 1;
				break;
			}
		}
		boxes[selected] = makeBox(colors, box.start, split);
		boxes.push_back(makeBox(colors, split, box.end));
	}

	std::vector<std::array<uint8_t, 3>> palette(kPaletteSize, {0, 0, 0});
	for (size_t i = 0; i < boxes.size(); i++) {
		uint64_t red = 0;
		uint64_t green = 0;
		uint64_t blue = 0;
		uint64_t count = 0;
		for (size_t j = boxes[i].start; j < boxes[i].end; j++) {
			red += static_cast<uint64_t>(colors[j].red) * colors[j].count;
			green += static_cast<uint64_t>(colors[j].green) * colors[j].count;
			blue += static_cast<uint64_t>(colors[j].blue) * colors[j].count;
			count += colors[j].count;
		}
		if (count > 0) {
			palette[i] = {
				static_cast<uint8_t>(red / count),
				static_cast<uint8_t>(green / count),
				static_cast<uint8_t>(blue / count),
			};
		}
	}

	bucketMap.assign(kColorCount, 0);
	for (const auto& color : colors) {
		int bestIndex = 0;
		uint32_t bestDistance = UINT32_MAX;
		for (size_t i = 0; i < boxes.size(); i++) {
			const int red = static_cast<int>(color.red) - palette[i][0];
			const int green = static_cast<int>(color.green) - palette[i][1];
			const int blue = static_cast<int>(color.blue) - palette[i][2];
			const uint32_t distance = static_cast<uint32_t>(
				3 * red * red + 4 * green * green + 2 * blue * blue
			);
			if (distance < bestDistance) {
				bestDistance = distance;
				bestIndex = static_cast<int>(i);
			}
		}
		bucketMap[color.bucket] = static_cast<uint8_t>(bestIndex);
	}
	return palette;
}

std::vector<uint8_t> encodeLzw(const std::vector<uint8_t>& indices) {
	constexpr uint16_t clearCode = 256;
	constexpr uint16_t endCode = 257;
	std::vector<uint8_t> output;
	uint32_t bitBuffer = 0;
	int bitCount = 0;
	auto writeCode = [&](uint16_t code, int codeSize) {
		bitBuffer |= static_cast<uint32_t>(code) << bitCount;
		bitCount += codeSize;
		while (bitCount >= 8) {
			output.push_back(static_cast<uint8_t>(bitBuffer & 0xff));
			bitBuffer >>= 8;
			bitCount -= 8;
		}
	};

	std::unordered_map<uint32_t, uint16_t> dictionary;
	dictionary.reserve(4096);
	uint16_t nextCode = 258;
	int codeSize = 9;
	writeCode(clearCode, codeSize);

	if (!indices.empty()) {
		uint16_t prefix = indices[0];
		for (size_t i = 1; i < indices.size(); i++) {
			const uint8_t symbol = indices[i];
			const uint32_t key = (static_cast<uint32_t>(prefix) << 8) | symbol;
			const auto found = dictionary.find(key);
			if (found != dictionary.end()) {
				prefix = found->second;
				continue;
			}

			writeCode(prefix, codeSize);
			if (nextCode < 4096) {
				dictionary.emplace(key, nextCode++);
				if (nextCode > (1u << codeSize) && codeSize < 12) codeSize++;
			} else {
				writeCode(clearCode, codeSize);
				dictionary.clear();
				nextCode = 258;
				codeSize = 9;
			}
			prefix = symbol;
		}
		writeCode(prefix, codeSize);
	}
	writeCode(endCode, codeSize);
	if (bitCount > 0) output.push_back(static_cast<uint8_t>(bitBuffer & 0xff));
	return output;
}

}  // namespace

GifEncoder::GifEncoder(const char* path, int width, int height)
	: width_(width), height_(height), pendingFrame_(static_cast<size_t>(width) * height * 4) {
	if (width <= 0 || height <= 0 || width > 65535 || height > 65535) {
		failed_ = true;
		return;
	}
	file_ = std::fopen(path, "wb");
	if (!file_) {
		failed_ = true;
		return;
	}

	const uint8_t header[] = {
		'G', 'I', 'F', '8', '9', 'a',
		static_cast<uint8_t>(width), static_cast<uint8_t>(width >> 8),
		static_cast<uint8_t>(height), static_cast<uint8_t>(height >> 8),
		0x70, 0x00, 0x00,
		0x21, 0xff, 0x0b, 'N', 'E', 'T', 'S', 'C', 'A', 'P', 'E', '2', '.', '0',
		0x03, 0x01, 0x00, 0x00, 0x00,
	};
	if (!writeBytes(header, sizeof(header))) failed_ = true;
}

GifEncoder::~GifEncoder() {
	if (file_) std::fclose(file_);
}

bool GifEncoder::isOpen() const {
	return file_ != nullptr && !failed_;
}

bool GifEncoder::addFrame(
	const uint8_t* rgba,
	int stride,
	int64_t timestampMs,
	bool flipVertical
) {
	if (!isOpen() || !rgba || stride < width_ * 4) return false;
	if (hasPendingFrame_) {
		const int64_t elapsed = std::max<int64_t>(20, timestampMs - pendingTimestampMs_);
		const auto delay = static_cast<uint16_t>(
			std::clamp<int64_t>((elapsed + 5) / 10, 2, 65535)
		);
		if (!writeFrame(pendingFrame_.data(), width_ * 4, delay)) return false;
	}

	for (int y = 0; y < height_; y++) {
		const int sourceY = flipVertical ? height_ - 1 - y : y;
		std::memcpy(
			pendingFrame_.data() + static_cast<size_t>(y) * width_ * 4,
			rgba + static_cast<size_t>(sourceY) * stride,
			static_cast<size_t>(width_) * 4
		);
	}
	pendingTimestampMs_ = timestampMs;
	hasPendingFrame_ = true;
	return true;
}

bool GifEncoder::finish(int64_t endTimestampMs) {
	if (!isOpen() || !hasPendingFrame_) return false;
	const int64_t elapsed = std::max<int64_t>(20, endTimestampMs - pendingTimestampMs_);
	const auto delay = static_cast<uint16_t>(
		std::clamp<int64_t>((elapsed + 5) / 10, 2, 65535)
	);
	const bool frameWritten = writeFrame(pendingFrame_.data(), width_ * 4, delay);
	const bool trailerWritten = frameWritten && writeByte(0x3b);
	if (trailerWritten && std::fflush(file_) != 0) failed_ = true;
	return trailerWritten && !failed_;
}

bool GifEncoder::writeFrame(const uint8_t* rgba, int stride, uint16_t delayCs) {
	std::vector<std::array<uint8_t, 3>> palette;
	std::vector<uint8_t> indices;
	if (!makeExactPalette(rgba, width_, height_, stride, palette, indices)) {
		std::vector<ColorBin> bins;
		std::vector<uint8_t> bucketMap;
		palette = makePalette(rgba, width_, height_, stride, bins, bucketMap);
		indices.resize(static_cast<size_t>(width_) * height_);
		for (int y = 0; y < height_; y++) {
			const uint8_t* row = rgba + static_cast<size_t>(y) * stride;
			for (int x = 0; x < width_; x++) {
				const uint8_t* pixel = row + static_cast<size_t>(x) * 4;
				indices[static_cast<size_t>(y) * width_ + x] = bucketMap[
					colorBucket(pixel[0], pixel[1], pixel[2])
				];
			}
		}
	}
	const auto compressed = encodeLzw(indices);

	const uint8_t graphicsControl[] = {
		0x21, 0xf9, 0x04, 0x00,
		static_cast<uint8_t>(delayCs), static_cast<uint8_t>(delayCs >> 8),
		0x00, 0x00,
	};
	const uint8_t imageDescriptor[] = {
		0x2c, 0x00, 0x00, 0x00, 0x00,
		static_cast<uint8_t>(width_), static_cast<uint8_t>(width_ >> 8),
		static_cast<uint8_t>(height_), static_cast<uint8_t>(height_ >> 8),
		0x87,
	};
	if (!writeBytes(graphicsControl, sizeof(graphicsControl)) ||
		!writeBytes(imageDescriptor, sizeof(imageDescriptor))) return false;
	for (const auto& color : palette) {
		const uint8_t rgb[] = {color[0], color[1], color[2]};
		if (!writeBytes(rgb, sizeof(rgb))) return false;
	}
	if (!writeByte(8)) return false;
	for (size_t offset = 0; offset < compressed.size();) {
		const size_t blockSize = std::min<size_t>(255, compressed.size() - offset);
		if (!writeByte(static_cast<uint8_t>(blockSize)) ||
			!writeBytes(compressed.data() + offset, blockSize)) return false;
		offset += blockSize;
	}
	return writeByte(0) && std::fflush(file_) == 0;
}

bool GifEncoder::writeByte(uint8_t byte) {
	return writeBytes(&byte, 1);
}

bool GifEncoder::writeBytes(const uint8_t* bytes, size_t count) {
	if (!file_ || failed_) return false;
	if (std::fwrite(bytes, 1, count, file_) != count) {
		failed_ = true;
		return false;
	}
	return true;
}
