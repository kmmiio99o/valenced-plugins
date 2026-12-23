import { applyBackupArchive } from '../native'
import { internalPlugins } from './registry'
import type { PluginApi } from '@valenced/plugins/types'
import type { BackupSelection, LocalBackup } from '../types'

export async function restoreArchive(
	api: PluginApi,
	backup: LocalBackup,
	selection: BackupSelection,
	archiveToken?: string,
): Promise<{
	plugins: Set<string>
	pluginData: Set<string>
	backgroundPath: string | null
	notes: string[]
}> {
	const plugins = new Set<string>()
	const pluginData = new Set<string>()
	const notes: string[] = []
	if (!archiveToken) {
		return { plugins, pluginData, backgroundPath: null, notes }
	}

	const pluginIds = selection.plugins
		? Object.entries(backup.plugins)
				.filter(
					([, plugin]) =>
						plugin.binary === true && plugin.source?.repo === null,
				)
				.map(([id]) => id)
		: []
	const pluginDataIds = selection.plugins
		? Object.entries(backup.plugins)
				.filter(([, plugin]) => (plugin.assets?.length ?? 0) > 0)
				.map(([id]) => id)
		: []
	const internal = internalPlugins(api)
	for (const id of pluginIds) {
		const plugin = internal.pList.get(id)
		if (
			plugin &&
			internal.isPluginInternal(internal.getInternalPluginMeta(plugin))
		) {
			throw new Error(`Refusing to replace internal plugin "${id}".`)
		}
	}
	const archived = await applyBackupArchive(
		archiveToken,
		pluginIds,
		pluginDataIds,
		selection.themes &&
			backup.appearance.themes.background?.archivePath === 'assets/background',
	)
	for (const id of archived.plugins) plugins.add(id)
	for (const id of archived.pluginData) pluginData.add(id)
	if (plugins.size > 0 || pluginData.size > 0) {
		api.plugin.requireReload()
	}
	if (plugins.size > 0) {
		notes.push(
			'Embedded plugin files were restored. Restart Valenced to load them.',
		)
	}
	if (pluginData.size > 0) {
		notes.push(
			'Legacy Themes font files were restored. Restart Valenced to load them.',
		)
	}
	return {
		plugins,
		pluginData,
		backgroundPath: archived.backgroundPath,
		notes,
	}
}
