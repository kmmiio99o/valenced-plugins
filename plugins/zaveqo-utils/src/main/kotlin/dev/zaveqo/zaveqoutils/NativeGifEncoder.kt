package dev.zaveqo.zaveqoutils

import android.content.Context
import android.os.Build
import java.nio.ByteBuffer
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest

internal object NativeGifEncoder {
	/** ABIs the bundled libmp4togif.so is built for (keep in sync with build.gradle.kts). */
	private val supportedAbis = setOf("arm64-v8a", "x86_64")

	/** True when this device can load the bundled encoder. */
	val isSupportedAbi: Boolean
		get() = Build.SUPPORTED_ABIS.any { it in supportedAbis }

	private var loaded = false

	@Synchronized
	private fun ensureLoaded(context: Context) {
		if (loaded) return
		val classLoader = NativeGifEncoder::class.java.classLoader
			?: error("GIF encoder class loader is unavailable")
		val abi = Build.SUPPORTED_ABIS.firstOrNull { it in supportedAbis }
			?: error("GIF conversion is not supported on this device architecture")
		val resource = "native/$abi/libmp4togif.so"
		val bytes = classLoader.getResourceAsStream(resource)?.use { it.readBytes() }
			?: error("The bundled GIF encoder is missing for $abi")
		val digest = MessageDigest.getInstance("SHA-256")
			.digest(bytes)
			.joinToString("") { "%02x".format(it) }
		val library = File(context.codeCacheDir, "zaveqo-utils/native/$digest/libmp4togif.so")
		if (!library.isFile) {
			library.parentFile?.mkdirs()
			val temporary = File(library.parentFile, "${library.name}.tmp")
			FileOutputStream(temporary).use { it.write(bytes) }
			check(temporary.renameTo(library)) { "Unable to install the bundled GIF encoder" }
		}
		System.load(library.absolutePath)
		loaded = true
	}

	fun open(context: Context, output: File, width: Int, height: Int): Long {
		ensureLoaded(context)
		return nativeOpen(output.absolutePath, width, height)
	}

	fun addFrame(
		handle: Long,
		frame: ByteBuffer,
		width: Int,
		height: Int,
		timestampMs: Long,
	): Boolean = nativeAddFrame(handle, frame, width, height, timestampMs)

	fun finish(handle: Long, endTimestampMs: Long): Boolean =
		nativeFinish(handle, endTimestampMs)

	fun abort(handle: Long) {
		if (handle != 0L) nativeAbort(handle)
	}

	private external fun nativeOpen(outputPath: String, width: Int, height: Int): Long
	private external fun nativeAddFrame(
		handle: Long,
		frame: ByteBuffer,
		width: Int,
		height: Int,
		timestampMs: Long,
	): Boolean
	private external fun nativeFinish(handle: Long, endTimestampMs: Long): Boolean
	private external fun nativeAbort(handle: Long)
}
