import { callNativeMethod } from '@valenced/modules/native'
import { fromPortablePath } from './portable-path'
import { providerAvailable } from './restore-appearance-utils'
import type { PluginApi } from '@valenced/plugins/types'
import type { BackupAppearance } from '../types'

export async function restoreFonts(
	api: PluginApi,
	appearance: BackupAppearance,
	issues: string[],
): Promise<boolean> {
	try {
		const fonts = appearance.fonts
		const unavailable =
			fonts &&
			Object.values(fonts.families).some(
				font => !providerAvailable(api, font.plugin),
			)
		if (unavailable) {
			issues.push(
				'Fonts were skipped because a font provider plugin is not enabled.',
			)
			return false
		}
		const resolved = fonts
			? {
					families: Object.fromEntries(
						Object.entries(fonts.families).map(([family, font]) => [
							family,
							{
								...font,
								variants: font.variants.map(variant => ({
									...variant,
									path:
										variant.path === 'system-ui'
											? variant.path
											: fromPortablePath(variant.path),
								})),
							},
						]),
					),
				}
			: null
		await callNativeMethod('valenced.themes.setFonts', [
			resolved ? JSON.stringify(resolved) : null,
		])
		return true
	} catch (error) {
		issues.push(
			`Fonts could not be restored: ${error instanceof Error ? error.message : String(error)}`,
		)
		return false
	}
}
