import { formatVersion } from '@valenced/plugins/utils'
import { BACKUP_SCHEMA, BACKUP_VERSION } from '../types'
import { toPortableAppearance } from './appearance-backup'
import {
	experimentOverrides,
	readAppearanceState,
	themesApiAvailable,
} from './appearance-state'
import {
	LEGACY_THEMES_PLUGIN_ID,
	legacyThemeAssetPaths,
} from './legacy-theme-assets'
import { internalPlugins, readPluginSettings, repositories } from './registry'
import type { PluginApi } from '@valenced/plugins/types'
import type { LocalBackup, PluginBackup } from '../types'
import type { RegisteredPlugin } from './registry'

export async function capturePlugin(
	plugin: RegisteredPlugin,
	api: PluginApi,
): Promise<[string, PluginBackup]> {
	const id = plugin.manifest.id
	const internal = internalPlugins(api)
	const meta = internal.getInternalPluginMeta(plugin)
	const source = !internal.isPluginInternal(meta)
		? {
				repo: meta.source?.repo ?? null,
				channel: meta.source?.channel ?? 'latest',
				held: meta.source?.held ?? false,
			}
		: null
	const settings = await readPluginSettings(plugin, id, api)
	const assets =
		id === LEGACY_THEMES_PLUGIN_ID ? legacyThemeAssetPaths(settings) : undefined
	return [
		id,
		{
			manifest: plugin.manifest,
			version: formatVersion(plugin.manifest.version),
			source,
			enabled: internal.isPluginEnabledInActiveSlot(plugin),
			...(source?.repo === null ? { binary: true as const } : {}),
			...(assets?.length ? { assets } : {}),
			...(settings === undefined ? {} : { settings }),
		},
	]
}

export async function createBackup(api: PluginApi): Promise<LocalBackup> {
	const selfId = api.plugin.manifest.id
	const internal = internalPlugins(api)
	const plugins = [...internal.pList.values()].filter(
		plugin =>
			plugin.manifest.id !== selfId &&
			!internal.isPluginInternal(internal.getInternalPluginMeta(plugin)),
	)
	const limitations: string[] = []
	const [repos, pluginEntries] = await Promise.all([
		repositories(api).listRepos(),
		Promise.all(plugins.map(plugin => capturePlugin(plugin, api))),
	])
	const themesAvailable = themesApiAvailable(api)
	const appearance: LocalBackup['appearance'] = themesAvailable
		? toPortableAppearance(readAppearanceState(), limitations)
		: {
				themes: { colors: null, background: null },
				fonts: null,
				icons: null,
				emojis: null,
			}
	if (!themesAvailable) {
		limitations.push(
			'Appearance selections were omitted because the Themes API plugin is not enabled.',
		)
	}
	const backup: LocalBackup = {
		schema: BACKUP_SCHEMA,
		version: BACKUP_VERSION,
		exportedAt: new Date().toISOString(),
		repositories: repos
			.filter(repo => !repo.internal)
			.map(repo => ({ url: repo.url, enabled: repo.enabled })),
		plugins: Object.fromEntries(pluginEntries),
		appearance,
		experiments: experimentOverrides(api),
		limitations,
	}
	return backup
}

export function backgroundSourcePath(api: PluginApi): string | null {
	if (!themesApiAvailable(api)) return null
	const path = readAppearanceState().background?.path
	return path && !path.startsWith('http://') && !path.startsWith('https://')
		? path
		: null
}
