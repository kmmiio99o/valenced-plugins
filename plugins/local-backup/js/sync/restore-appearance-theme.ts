import { callNativeMethod } from '@valenced/modules/native'
import { isPortablePath } from './portable-path'
import { providerAvailable, restoreAssetPath } from './restore-appearance-utils'
import type { PluginApi } from '@valenced/plugins/types'
import type { BackupAppearance } from '../types'

export async function restoreTheme(
	api: PluginApi,
	appearance: BackupAppearance,
	archivedBackgroundPath: string | null,
	issues: string[],
): Promise<boolean> {
	let changed = false
	try {
		await callNativeMethod('valenced.themes.setColors', [
			appearance.themes.colors
				? JSON.stringify(appearance.themes.colors)
				: null,
		])
		changed = true
		const background = appearance.themes.background
		if (
			background?.path &&
			isPortablePath(background.path) &&
			!providerAvailable(api, background.path.plugin)
		) {
			issues.push(
				'Background was skipped because its provider plugin is not enabled.',
			)
		} else if (background?.archivePath && !archivedBackgroundPath) {
			issues.push(
				'Background was not restored because its image is missing from the archive.',
			)
		} else {
			let resolved = background
				? {
						...background,
						...(background.path
							? { path: restoreAssetPath(background.path) }
							: {}),
					}
				: null
			if (background?.archivePath && archivedBackgroundPath && resolved) {
				const importedPath = await callNativeMethod(
					'valenced.themes.importBackground',
					[`file://${archivedBackgroundPath}`],
				)
				resolved = {
					...resolved,
					source: 'custom',
					path: importedPath,
				}
			}
			await callNativeMethod('valenced.themes.setBackground', [
				resolved ? JSON.stringify(resolved) : null,
			])
		}
	} catch (error) {
		issues.push(
			`Themes could not be restored: ${error instanceof Error ? error.message : String(error)}`,
		)
	}
	return changed
}
