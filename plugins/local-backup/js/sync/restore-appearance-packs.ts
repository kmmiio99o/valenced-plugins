import { callNativeMethod } from '@valenced/modules/native'
import { fromPortablePath } from './portable-path'
import { providerAvailable } from './restore-appearance-utils'
import type { PluginApi } from '@valenced/plugins/types'
import type { BackupAppearance } from '../types'

export async function restoreIcons(
	api: PluginApi,
	appearance: BackupAppearance,
	issues: string[],
): Promise<boolean> {
	try {
		const icons = appearance.icons
		if (icons && !providerAvailable(api, icons.plugin)) {
			issues.push(
				'Icons were skipped because the icon provider plugin is not enabled.',
			)
			return false
		}
		const resolved = icons
			? {
					...icons,
					icons: Object.fromEntries(
						Object.entries(icons.icons).map(([name, path]) => [
							name,
							fromPortablePath(path),
						]),
					),
					drawables: Object.fromEntries(
						Object.entries(icons.drawables).map(([name, path]) => [
							name,
							fromPortablePath(path),
						]),
					),
				}
			: null
		await callNativeMethod('valenced.themes.setIcons', [
			resolved ? JSON.stringify(resolved) : null,
		])
		return true
	} catch (error) {
		issues.push(
			`Icons could not be restored: ${error instanceof Error ? error.message : String(error)}`,
		)
		return false
	}
}

export async function restoreEmojis(
	api: PluginApi,
	appearance: BackupAppearance,
	issues: string[],
): Promise<boolean> {
	try {
		const emojis = appearance.emojis
		if (emojis && !providerAvailable(api, emojis.plugin)) {
			issues.push(
				'Emojis were skipped because the emoji provider plugin is not enabled.',
			)
			return false
		}
		const resolved = emojis
			? {
					...emojis,
					...(emojis.images ? { images: fromPortablePath(emojis.images) } : {}),
					...(emojis.font && emojis.font !== 'system'
						? { font: fromPortablePath(emojis.font) }
						: {}),
				}
			: null
		await callNativeMethod('valenced.themes.setEmoji', [
			resolved ? JSON.stringify(resolved) : null,
		])
		return true
	} catch (error) {
		issues.push(
			`Emojis could not be restored: ${error instanceof Error ? error.message : String(error)}`,
		)
		return false
	}
}
