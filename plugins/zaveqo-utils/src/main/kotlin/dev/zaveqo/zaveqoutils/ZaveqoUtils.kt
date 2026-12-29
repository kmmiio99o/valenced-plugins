@file:JvmName("ZaveqoUtils")

package dev.zaveqo.zaveqoutils

import android.content.Context
import android.net.Uri
import app.valenced.bridge.asDelegate
import app.valenced.plugins.PluginScope
import app.valenced.plugins.plugin
import app.valenced.xposed.api.registerNativeAsyncMethod
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

@Suppress("UNUSED")
val zaveqoUtils = plugin {
	start {
		// Lets JS lock the MP4 to GIF settings off on devices whose ABI has
		// no bundled libmp4togif.so, instead of failing at conversion time.
		registerNativeAsyncMethod("${manifest.id}.mp4ToGifSupported") {
			NativeGifEncoder.isSupportedAbi
		}
		registerNativeAsyncMethod("${manifest.id}.convertMp4ToGif") { args ->
			val values = args.asDelegate()
			val uri by values.string()
			val filename by values.string()
			val options by values.string()
			val context = awaitAppContext()
			Mp4ToGifConverter.convert(
				context,
				Uri.parse(uri),
				filename,
				Mp4ToGifOptions.fromJson(options),
			)
		}
	}
}

private suspend fun PluginScope.awaitAppContext(): Context =
	suspendCancellableCoroutine { continuation ->
		withAppContext { context ->
			if (continuation.isActive) continuation.resume(context.applicationContext)
		}
	}
