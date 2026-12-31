package dev.kmmiio99o.customappicons

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.graphics.Bitmap
import android.graphics.drawable.Icon

/**
 * Pin/update/remove operations for the single home-screen shortcut that
 * carries the custom icon.
 *
 * There is no "remove pinned shortcut" API: disabling is how an app takes its
 * own pinned shortcut off the launcher, and re-enabling restores it — so a
 * re-apply after a revert goes enable → update.
 */
internal object ShortcutPinning {
	private const val SHORTCUT_ID = "dev.kmmiio99o.custom-app-icons.applied"
	private const val SHORT_LABEL = "Discord"

	/**
	 * Pins or refreshes the shortcut with [bitmap].
	 *
	 * @return the action for the JS toast: `updated` for a silent switch,
	 * `requested` when the launcher still has to show its one-time prompt.
	 * @throws IconException when the launcher can't take the shortcut.
	 */
	fun pin(context: Context, manager: ShortcutManager, bitmap: Bitmap): String {
		val launchIntent = resolveLaunchIntent(context)
			?: throw IconException("Couldn't find Discord's launcher activity.")
		val shortcut = ShortcutInfo.Builder(context, SHORTCUT_ID)
			.setShortLabel(SHORT_LABEL)
			// An adaptive icon tells the launcher to use the bitmap as a full
			// icon-canvas foreground. A plain `createWithBitmap` gets treated as
			// a legacy icon on many launchers: they wrap it, scale it into their
			// safe zone and put a background behind it — which shows up as a
			// small image inside a thick border on the home screen.
			.setIcon(Icon.createWithAdaptiveBitmap(bitmap))
			.setIntent(launchIntent)
			.build()

		// A previous revert may have left this id disabled; re-enable it so the
		// launcher accepts the pin again. Unknown ids are ignored.
		try {
			manager.enableShortcuts(listOf(SHORTCUT_ID))
		} catch (_: Exception) {
		}

		if (isPinned(manager)) {
			try {
				manager.updateShortcuts(listOf(shortcut))
				return "updated"
			} catch (_: Exception) {
				// Fall through to a fresh pin request.
			}
		}

		if (!manager.isRequestPinShortcutSupported) {
			throw IconException("This launcher doesn't support adding shortcuts.")
		}
		// First apply: the launcher shows its one "Add to Home screen" prompt.
		if (!manager.requestPinShortcut(shortcut, null)) {
			throw IconException("The launcher refused to pin the icon.")
		}
		return "requested"
	}

	/** Takes the shortcut off the launcher; unknown/disabled ids are ignored. */
	fun remove(manager: ShortcutManager) {
		try {
			manager.disableShortcuts(listOf(SHORTCUT_ID))
		} catch (_: Exception) {
		}
	}

	/** Whether our shortcut is currently pinned on the launcher. */
	fun isPinned(manager: ShortcutManager): Boolean =
		manager.pinnedShortcuts.any { it.id == SHORTCUT_ID }

	/**
	 * The intent for the currently enabled launcher alias. Discord switches its
	 * own icon between `activity-alias` components, and the package manager
	 * already filters disabled ones, so the first hit is the icon being shown.
	 */
	private fun resolveLaunchIntent(context: Context): Intent? {
		val query = Intent(Intent.ACTION_MAIN)
			.addCategory(Intent.CATEGORY_LAUNCHER)
			.setPackage(context.packageName)
		val activity = context.packageManager
			.queryIntentActivities(query, 0)
			.firstOrNull()
			?.activityInfo
			?: return null
		return Intent(Intent.ACTION_MAIN)
			.addCategory(Intent.CATEGORY_LAUNCHER)
			.setComponent(ComponentName(context.packageName, activity.name))
	}
}
