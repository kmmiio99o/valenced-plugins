package dev.zaveqo.zaveqoutils

import android.content.Context
import android.net.Uri
import java.io.File
import java.io.IOException
import kotlin.coroutines.coroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

internal object Mp4ToGifConverter {
	suspend fun convert(
		context: Context,
		sourceUri: Uri,
		sourceName: String,
		options: Mp4ToGifOptions,
	): Map<String, Any> = withContext(Dispatchers.IO) {
		require(sourceUri.scheme == "content" || sourceUri.scheme == "file") {
			"Choose a video stored on this device"
		}
		require(sourceName.endsWith(".mp4", ignoreCase = true)) {
			"Only MP4 videos can be converted"
		}

		val outputDirectory = File(context.cacheDir, "zaveqo-utils/mp4-to-gif")
		check(outputDirectory.isDirectory || outputDirectory.mkdirs()) {
			"Unable to create temporary GIF output storage"
		}
		val output = File.createTempFile("conversion-", ".gif", outputDirectory)
		val maxBytes = options.maxFileSizeMb.toLong() * 1024L * 1024L
		var quality = OutputQuality(options.fps, options.maxSide)
		var result: Map<String, Any>? = null

		while (result == null) {
			try {
				result = encodeAttempt(
					context,
					sourceUri,
					sourceName,
					output,
					options,
					quality,
					maxBytes,
				)
			} catch (error: GifSizeLimitExceededException) {
				if (!output.delete() && output.exists()) {
					throw IOException("Unable to discard the oversized GIF", error)
				}
				quality = quality.lower() ?: throw IOException(
					"The GIF still exceeds ${options.maxFileSizeMb} MB at the lowest frame rate and resolution. Choose a shorter or less detailed video.",
					error,
				)
			} catch (error: Throwable) {
				if (output.exists() && !output.delete()) {
					error.addSuppressed(IOException("Unable to delete the incomplete GIF"))
				}
				throw error
			}
		}
		checkNotNull(result)
	}

	private suspend fun encodeAttempt(
		context: Context,
		sourceUri: Uri,
		sourceName: String,
		output: File,
		options: Mp4ToGifOptions,
		quality: OutputQuality,
		maxBytes: Long,
	): Map<String, Any> {
		var handle = 0L
		try {
			var outputWidth = 0
			var outputHeight = 0
			Mp4FrameSource(
				context,
				sourceUri,
				options.maxDurationSeconds * 1_000_000L,
			).use { source ->
				val (width, height) = source.outputSize(quality.maxSide)
				outputWidth = width
				outputHeight = height
				source.start(width, height)
				handle = NativeGifEncoder.open(context, output, width, height)
				check(handle != 0L) { "Unable to start the GIF encoder" }

				val frameIntervalUs = 1_000_000L / quality.fps
				var frameIndex = 0L
				while (frameIndex * frameIntervalUs < source.durationUs) {
					coroutineContext.ensureActive()
					val frameTimeUs = source.advance(frameIndex * frameIntervalUs)
					if (frameTimeUs < 0L || frameTimeUs >= source.durationUs) break
					val frame = source.readFrame()
					check(
						NativeGifEncoder.addFrame(
							handle,
							frame,
							width,
							height,
							frameTimeUs / 1_000L,
						),
					) { "The native GIF encoder could not write a video frame" }
					if (output.length() > maxBytes) {
						throw GifSizeLimitExceededException(options.maxFileSizeMb)
					}
					frameIndex++
				}
				check(frameIndex > 0L) { "The selected video contains no decodable frames" }
				val endTimestampMs = source.durationUs / 1_000L
				val finished = NativeGifEncoder.finish(handle, endTimestampMs)
				handle = 0L
				check(finished) {
					"The GIF encoder could not finish the file"
				}
			}

			if (output.length() > maxBytes) {
				throw GifSizeLimitExceededException(options.maxFileSizeMb)
			}
			check(output.isFile && output.length() > 0L) {
				"The GIF encoder produced an empty file"
			}
			return mapOf(
				"uri" to Uri.fromFile(output).toString(),
				"filename" to "${safeBaseName(sourceName)}.gif",
				"bytes" to output.length(),
				"width" to outputWidth,
				"height" to outputHeight,
				"fps" to quality.fps,
			)
		} catch (error: Throwable) {
			NativeGifEncoder.abort(handle)
			throw error
		}
	}

	private data class OutputQuality(val fps: Int, val maxSide: Int) {
		fun lower(): OutputQuality? {
			val next = OutputQuality(
				fps = (fps * 3 / 4).coerceAtLeast(MIN_FPS),
				maxSide = (maxSide * 3 / 4).coerceAtLeast(MIN_SIDE),
			)
			return next.takeIf { it != this }
		}

		private companion object {
			const val MIN_FPS = 5
			const val MIN_SIDE = 160
		}
	}

	private class GifSizeLimitExceededException(limitMb: Int) :
		IOException("The GIF exceeds the $limitMb MB size limit")

	private fun safeBaseName(sourceName: String): String =
		sourceName.substringAfterLast('/').substringBeforeLast('.')
			.replace(Regex("[^A-Za-z0-9 _.-]"), "_")
			.trim()
			.take(80)
			.ifBlank { "converted" }
}
