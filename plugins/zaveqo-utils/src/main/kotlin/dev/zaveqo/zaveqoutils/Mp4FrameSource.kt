package dev.zaveqo.zaveqoutils

import android.content.Context
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import android.os.Build
import android.view.Surface
import java.io.Closeable
import java.io.IOException
import kotlin.math.max
import kotlin.math.min

internal class Mp4FrameSource(
	context: Context,
	uri: Uri,
	maxDurationUs: Long,
) : Closeable {
	private val extractor = MediaExtractor()
	private val format: MediaFormat
	private val rotation: Int
	private var codec: MediaCodec? = null
	private var outputReader: SurfaceFrameReader? = null
	private var decoderSurface: Surface? = null
	private val bufferInfo = MediaCodec.BufferInfo()
	private var inputDone = false
	private var done = false
	private var idleOutputRounds = 0

	val width: Int
	val height: Int
	val durationUs: Long

	init {
		try {
			extractor.setDataSource(context, uri, null)
			val trackIndex = (0 until extractor.trackCount).firstOrNull { index ->
				extractor.getTrackFormat(index)
					.getString(MediaFormat.KEY_MIME)
					?.startsWith("video/") == true
			} ?: throw IOException("The selected MP4 has no video track")
			extractor.selectTrack(trackIndex)
			format = extractor.getTrackFormat(trackIndex)
			rotation = if (format.containsKey(MediaFormat.KEY_ROTATION)) {
				format.getInteger(MediaFormat.KEY_ROTATION).let { ((it % 360) + 360) % 360 }
			} else {
				0
			}
			require(rotation in setOf(0, 90, 180, 270)) {
				"The selected video uses an unsupported rotation"
			}
			val encodedWidth = format.getInteger(MediaFormat.KEY_WIDTH)
			val encodedHeight = format.getInteger(MediaFormat.KEY_HEIGHT)
			require(encodedWidth > 0 && encodedHeight > 0) {
				"The selected video has invalid frame dimensions"
			}
			val rotated = rotation == 90 || rotation == 270
			width = if (rotated) encodedHeight else encodedWidth
			height = if (rotated) encodedWidth else encodedHeight
			val mediaDurationUs = if (format.containsKey(MediaFormat.KEY_DURATION)) {
				format.getLong(MediaFormat.KEY_DURATION)
			} else {
				0L
			}
			durationUs = if (mediaDurationUs > 0L) {
				min(mediaDurationUs, maxDurationUs)
			} else {
				maxDurationUs
			}
		} catch (error: Exception) {
			extractor.release()
			throw error
		}
	}

	fun outputSize(maxSide: Int): Pair<Int, Int> {
		val scale = min(1.0, maxSide.toDouble() / max(width, height))
		return (width * scale).toInt().coerceAtLeast(1) to
			(height * scale).toInt().coerceAtLeast(1)
	}

	fun start(outputWidth: Int, outputHeight: Int) {
		extractor.seekTo(0L, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
		baseTimeUs = extractor.sampleTime.coerceAtLeast(0L)
		val reader = SurfaceFrameReader(
			width = format.getInteger(MediaFormat.KEY_WIDTH),
			height = format.getInteger(MediaFormat.KEY_HEIGHT),
			outputWidth = outputWidth,
			outputHeight = outputHeight,
			rotation = rotation,
		)
		outputReader = reader
		reader.start()
		decoderSurface = Surface(reader.surfaceTexture)

		val mime = format.getString(MediaFormat.KEY_MIME)
			?: throw IOException("The selected MP4 has no video codec")
		if (
			Build.VERSION.SDK_INT >= 31 &&
			format.containsKey(MediaFormat.KEY_COLOR_TRANSFER)
		) {
			val transfer = format.getInteger(MediaFormat.KEY_COLOR_TRANSFER)
			if (
				transfer == MediaFormat.COLOR_TRANSFER_ST2084 ||
				transfer == MediaFormat.COLOR_TRANSFER_HLG
			) {
				format.setInteger(
					MediaFormat.KEY_COLOR_TRANSFER_REQUEST,
					MediaFormat.COLOR_TRANSFER_SDR_VIDEO,
				)
			}
		}
		val decoder = try {
			MediaCodec.createDecoderByType(mime)
		} catch (error: Exception) {
			throw IOException("This device cannot decode the MP4 video codec ($mime)", error)
		}
		codec = decoder
		decoder.configure(format, decoderSurface, null, 0)
		decoder.start()
	}

	fun advance(targetTimeUs: Long): Long {
		if (done) return -1L
		val decoder = checkNotNull(codec) { "Video decoder has not started" }
		while (true) {
			if (!inputDone) feedInput(decoder)
			val outputIndex = decoder.dequeueOutputBuffer(bufferInfo, CODEC_TIMEOUT_US)
			if (outputIndex < 0) {
				if (inputDone && ++idleOutputRounds > MAX_IDLE_OUTPUT_ROUNDS) {
					throw IOException("The video decoder stopped responding")
				}
				continue
			}
			idleOutputRounds = 0
			val frameTimeUs = bufferInfo.presentationTimeUs - baseTimeUs
			val isEndOfStream =
				bufferInfo.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0
			val hasFrame = bufferInfo.size > 0
			if (hasFrame && frameTimeUs >= durationUs) {
				decoder.releaseOutputBuffer(outputIndex, false)
				done = true
				return -1L
			}
			val render = hasFrame && frameTimeUs >= targetTimeUs
			if (render) outputReader?.prepareForFrame()
			decoder.releaseOutputBuffer(outputIndex, render)
			if (render) {
				val reader = checkNotNull(outputReader)
				reader.awaitFrame()
				reader.updateTexImage()
				done = isEndOfStream
				return frameTimeUs
			}
			if (isEndOfStream) {
				done = true
				return -1L
			}
		}
	}

	fun readFrame() = checkNotNull(outputReader).read()

	private fun feedInput(decoder: MediaCodec) {
		val inputIndex = decoder.dequeueInputBuffer(CODEC_TIMEOUT_US)
		if (inputIndex < 0) return
		val buffer = decoder.getInputBuffer(inputIndex)
			?: throw IOException("The video decoder did not provide an input buffer")
		buffer.clear()
		val size = extractor.readSampleData(buffer, 0)
		val sampleTimeUs = extractor.sampleTime
		if (size < 0 || sampleTimeUs - baseTimeUs > durationUs + INPUT_DRAIN_US) {
			decoder.queueInputBuffer(
				inputIndex,
				0,
				0,
				0L,
				MediaCodec.BUFFER_FLAG_END_OF_STREAM,
			)
			inputDone = true
		} else {
			decoder.queueInputBuffer(inputIndex, 0, size, sampleTimeUs, 0)
			extractor.advance()
		}
	}

	override fun close() {
		codec?.let { decoder ->
			try {
				decoder.stop()
			} catch (_: IllegalStateException) {
			}
			decoder.release()
		}
		decoderSurface?.release()
		outputReader?.close()
		extractor.release()
	}

	private companion object {
		const val CODEC_TIMEOUT_US = 10_000L
		const val INPUT_DRAIN_US = 1_000_000L
		const val MAX_IDLE_OUTPUT_ROUNDS = 500
	}

	private var baseTimeUs = 0L
}
