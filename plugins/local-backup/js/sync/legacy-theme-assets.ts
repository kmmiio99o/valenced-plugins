import { pluginStorageDirFor } from '@valenced/plugins/constants'
import { safeRelativePath } from './portable-path'
import { isRecord } from './registry'

export const LEGACY_THEMES_PLUGIN_ID = 'valenced.themes.legacy'

export function legacyThemeAssetPaths(settings: unknown): string[] {
	if (!isRecord(settings) || !isRecord(settings.fonts)) return []
	const root = `${pluginStorageDirFor(LEGACY_THEMES_PLUGIN_ID)}/fonts/`
	const assets = new Set<string>()
	for (const value of Object.values(settings.fonts)) {
		if (!isRecord(value) || !isRecord(value.files)) continue
		for (const path of Object.values(value.files)) {
			if (typeof path !== 'string' || !path.startsWith(root))
				throw new Error('Legacy Themes contains an invalid font file path.')
			const asset = `fonts/${path.slice(root.length)}`
			if (!safeRelativePath(asset))
				throw new Error('Legacy Themes contains an unsafe font file path.')
			assets.add(asset)
		}
	}
	return [...assets].sort()
}

export function restoreLegacyThemeAssetPaths(
	settings: Record<string, unknown>,
	assets: string[],
): Record<string, unknown> {
	const root = pluginStorageDirFor(LEGACY_THEMES_PLUGIN_ID)
	const fonts = settings.fonts
	if (!isRecord(fonts)) return settings
	const filesToRestore = new Set(assets)
	const restoredFonts = Object.fromEntries(
		Object.entries(fonts).map(([url, value]) => {
			if (!isRecord(value) || !isRecord(value.files)) return [url, value]
			const files = Object.fromEntries(
				Object.entries(value.files).map(([name, path]) => {
					if (typeof path !== 'string') return [name, path]
					const asset = assets.find(candidate =>
						path.endsWith(`/valenced.themes.legacy/${candidate}`),
					)
					if (!asset) return [name, path]
					filesToRestore.delete(asset)
					return [name, `${root}/${asset}`]
				}),
			)
			return [url, { ...value, files }]
		}),
	)
	if (filesToRestore.size > 0)
		throw new Error('Legacy Themes backup is missing font file references.')
	return { ...settings, fonts: restoredFonts }
}
