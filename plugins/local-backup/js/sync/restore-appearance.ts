import { internalPlugins } from './registry'
import { restoreFonts } from './restore-appearance-fonts'
import { restoreEmojis, restoreIcons } from './restore-appearance-packs'
import { restoreTheme } from './restore-appearance-theme'
import type { PluginApi } from '@valenced/plugins/types'
import type { BackupSelection, LocalBackup } from '../types'

export async function restoreAppearance(
	api: PluginApi,
	backup: LocalBackup,
	selection: BackupSelection,
	archivedBackgroundPath: string | null,
	issues: string[],
): Promise<boolean> {
	const internal = internalPlugins(api)
	const themesPlugin = internal.pList.get('valenced.api.themes')
	if (!themesPlugin) {
		issues.push(
			'Appearance was not restored because the Themes API plugin is unavailable.',
		)
		return false
	}
	const wasEnabled = internal.isPluginEnabledInActiveSlot(themesPlugin)
	try {
		if (!wasEnabled) {
			try {
				await internal.enablePluginInActiveSlot(themesPlugin)
			} catch (error) {
				issues.push(
					`Themes API could not be enabled for appearance restore: ${error instanceof Error ? error.message : String(error)}`,
				)
				return false
			}
		}
		if (!internal.isPluginEnabledInActiveSlot(themesPlugin)) {
			issues.push('Themes API did not become available for appearance restore.')
			return false
		}
		if (!internal.isPluginStarted(themesPlugin)) {
			try {
				await internal.runPluginLate(themesPlugin)
			} catch (error) {
				issues.push(
					`Themes API could not be started for appearance restore: ${error instanceof Error ? error.message : String(error)}`,
				)
				return false
			}
		}
		let changed = false
		if (selection.themes) {
			const themeChanged = await restoreTheme(
				api,
				backup.appearance,
				archivedBackgroundPath,
				issues,
			)
			changed = themeChanged || changed
		}
		if (selection.fonts) {
			const fontsChanged = await restoreFonts(api, backup.appearance, issues)
			changed = fontsChanged || changed
		}
		if (selection.icons) {
			const iconsChanged = await restoreIcons(api, backup.appearance, issues)
			changed = iconsChanged || changed
		}
		if (selection.emojis) {
			const emojisChanged = await restoreEmojis(api, backup.appearance, issues)
			changed = emojisChanged || changed
		}
		return changed
	} finally {
		if (!wasEnabled) {
			try {
				if (internal.isPluginEnabledInActiveSlot(themesPlugin))
					await internal.disablePluginInActiveSlot(themesPlugin)
			} catch (error) {
				issues.push(
					`Themes API could not be returned to its disabled state: ${error instanceof Error ? error.message : String(error)}`,
				)
			}
		}
	}
}

export function recordAppearanceReload(
	api: PluginApi,
	notes: string[],
	issues: string[],
): void {
	const internal = internalPlugins(api)
	const themesPlugin = internal.pList.get('valenced.api.themes')
	if (!themesPlugin) {
		issues.push(
			'Appearance selections were saved, but the Themes API plugin is unavailable for reload.',
		)
		return
	}
	if (!internal.isPluginEnabledInActiveSlot(themesPlugin)) {
		notes.push(
			'Appearance selections were saved. The Themes API remains disabled and will apply them when enabled.',
		)
		return
	}
	try {
		themesPlugin.requireReload()
		notes.push(
			'Appearance selections were saved. Restart Valenced to apply pack changes and refresh the theme picker.',
		)
	} catch (error) {
		issues.push(
			`Appearance selections were saved, but the Themes API plugin could not be marked for reload: ${error instanceof Error ? error.message : String(error)}`,
		)
	}
}
