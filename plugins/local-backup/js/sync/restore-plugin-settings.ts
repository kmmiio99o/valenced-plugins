import { restorePluginUpdatePreferences } from '../native'
import { restoreLegacyThemeAssetPaths } from './legacy-theme-assets'
import { getPluginStorage, internalPlugins, repositories } from './registry'
import type { PluginApi } from '@valenced/plugins/types'
import type { LocalBackup } from '../types'

export async function restorePluginSettings(
	api: PluginApi,
	backup: LocalBackup,
	restoredPluginDataIds: Set<string>,
	archiveToken: string | undefined,
	issues: string[],
): Promise<void> {
	const internal = internalPlugins(api)
	const repoApi = repositories(api)
	const unavailablePluginSources: string[] = []
	for (const [id, pluginBackup] of Object.entries(backup.plugins)) {
		const plugin = internal.pList.get(id)
		try {
			const storage = getPluginStorage(plugin, id, api)
			if (pluginBackup.settings === undefined) await storage.delete()
			else {
				const settings =
					id === 'valenced.themes.legacy' &&
					restoredPluginDataIds.has(id) &&
					pluginBackup.assets
						? restoreLegacyThemeAssetPaths(
								pluginBackup.settings,
								pluginBackup.assets,
							)
						: pluginBackup.settings
				await storage.set(settings, true)
			}
		} catch (error) {
			issues.push(
				`Plugin "${id}" settings could not be restored: ${error instanceof Error ? error.message : String(error)}`,
			)
		}
		if (pluginBackup.source?.repo) {
			if (!plugin) {
				unavailablePluginSources.push(id)
			} else {
				try {
					await repoApi.setPluginHeld(id, pluginBackup.source.held)
				} catch (error) {
					issues.push(
						`Plugin "${id}" update preference could not be restored: ${error instanceof Error ? error.message : String(error)}`,
					)
				}
			}
		}
	}
	if (unavailablePluginSources.length > 0) {
		if (!archiveToken) {
			for (const id of unavailablePluginSources) {
				issues.push(
					`Plugin "${id}" update preference could not be restored because the backup session expired.`,
				)
			}
			return
		}
		try {
			await restorePluginUpdatePreferences(
				archiveToken,
				unavailablePluginSources,
			)
		} catch (error) {
			for (const id of unavailablePluginSources) {
				issues.push(
					`Plugin "${id}" update preference could not be restored: ${error instanceof Error ? error.message : String(error)}`,
				)
			}
		}
	}
}
