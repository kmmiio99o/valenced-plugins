package dev.kmmiio99o.customappicons

import android.content.Context
import android.content.pm.ShortcutManager
import android.os.Build

/** Expected, user-presentable failure inside the icon pipeline. */
internal class IconException(message: String) : Exception(message)

/**
 * Applies a custom icon by pinning a home-screen shortcut that carries the
 * bitmap.
 *
 * Discord only ever swaps between its own pre-baked `activity-alias` resources
 * via `setComponentEnabledSetting`, and the launcher loads icon images in its
 * own process — so a pinned shortcut is the only channel from inside Discord's
 * process that can put a user image on the home screen without touching
 * valenced's core.
 */
internal object LauncherIcon {
	/**
	 * Pins or updates the shortcut when [dataUri] carries an image, removes it
	 * when [dataUri] is empty. Always returns a map (`{ ok, action?, message? }`)
	 * instead of throwing, so the JS side can surface the launcher's reason.
	 */
	fun setIcon(context: Context, dataUri: String): Map<String, Any> {
		if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
			return failure("Changing the home screen icon requires Android 8.0 or newer.")
		}
		val shortcutManager = context.getSystemService(ShortcutManager::class.java)
			?: return failure("This launcher does not support home screen shortcuts.")

		return try {
			if (dataUri.isEmpty()) {
				ShortcutPinning.remove(shortcutManager)
				success("removed")
			} else {
				val bitmap = IconBitmap.decode(dataUri)
					?: return failure("Couldn't read that image.")
				success(ShortcutPinning.pin(context, shortcutManager, bitmap))
			}
		} catch (error: Exception) {
			failure(error.message ?: "Couldn't update the home screen icon.")
		}
	}

	/** Whether the custom-icon shortcut is currently pinned on the launcher. */
	fun hasShortcut(context: Context): Boolean {
		if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
		val shortcutManager = context.getSystemService(ShortcutManager::class.java)
			?: return false
		return try {
			ShortcutPinning.isPinned(shortcutManager)
		} catch (_: Exception) {
			false
		}
	}

	internal fun success(action: String): Map<String, Any> =
		mapOf("ok" to true, "action" to action)

	internal fun failure(message: String): Map<String, Any> =
		mapOf("ok" to false, "message" to message)
}
