@file:JvmName("CustomAppIcons")

package dev.kmmiio99o.customappicons

import android.content.Context
import app.valenced.bridge.asDelegate
import app.valenced.plugins.PluginScope
import app.valenced.plugins.plugin
import app.valenced.xposed.api.registerNativeAsyncMethod
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

@Suppress("UNUSED")
val customAppIcons = plugin {
	start {
		registerNativeAsyncMethod("${manifest.id}.setIcon") { args ->
			val values = args.asDelegate()
			// Kept in the bridge signature for logging/telemetry; the shortcut slot
			// itself is a single constant id so switching never stacks shortcuts.
			@Suppress("UNUSED_PARAMETER") val iconId by values.string()
			val dataUri by values.string()
			val context = awaitAppContext()
			LauncherIcon.setIcon(context, dataUri)
		}

		// Lets the JS side reconcile after the user deletes the shortcut
		// straight from the home screen.
		registerNativeAsyncMethod("${manifest.id}.hasShortcut") { _ ->
			val context = awaitAppContext()
			LauncherIcon.hasShortcut(context)
		}
	}
}

private suspend fun PluginScope.awaitAppContext(): Context =
	suspendCancellableCoroutine { continuation ->
		withAppContext { context ->
			if (continuation.isActive) continuation.resume(context.applicationContext)
		}
	}
