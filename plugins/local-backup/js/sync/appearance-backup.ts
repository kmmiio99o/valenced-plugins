import { toPortablePath } from './portable-path'
import type {
	EmojiSelectionBackup,
	FontSourceBackup,
	FontVariantBackup,
	LocalBackup,
	PortableAssetPath,
} from '../types'
import type { AppearanceState } from './appearance-state'

export function toPortableAppearance(
	state: AppearanceState,
	limitations: string[],
): LocalBackup['appearance'] {
	const appearance: LocalBackup['appearance'] = {
		themes: {
			colors: state.colors
				? {
						plugin: state.colors.plugin,
						group: state.colors.group,
						theme: state.colors.theme,
						values: state.colors.values ?? {},
					}
				: null,
			background: null,
		},
		fonts: null,
		icons: null,
		emojis: null,
	}

	if (state.background) {
		const { source, path, opacity, blur, dimming } = state.background
		const remotePath =
			path?.startsWith('http://') || path?.startsWith('https://')
				? { url: path }
				: undefined
		appearance.themes.background = {
			source,
			...(remotePath ? { path: remotePath } : {}),
			...(path && !path.startsWith('http://') && !path.startsWith('https://')
				? { archivePath: 'assets/background' as const }
				: {}),
			...(opacity === undefined ? {} : { opacity }),
			...(blur === undefined ? {} : { blur }),
			...(dimming === undefined ? {} : { dimming }),
		}
	}

	if (state.fonts) {
		const families: Record<string, FontSourceBackup> = {}
		let portable = true
		for (const [family, font] of Object.entries(state.fonts.families)) {
			const variants: FontVariantBackup[] = []
			for (const variant of font.variants) {
				const path =
					variant.path === 'system-ui'
						? variant.path
						: toPortablePath(variant.path, font.plugin)
				if (!path) portable = false
				else {
					variants.push({
						path,
						weight: variant.weight ?? 400,
						italic: variant.italic ?? false,
						axes: variant.axes ?? {},
					})
				}
			}
			if (variants.length === font.variants.length) {
				families[family] = {
					plugin: font.plugin,
					group: font.group,
					pack: font.pack,
					variants,
				}
			}
		}
		if (portable) appearance.fonts = { families }
		else
			limitations.push(
				'One or more selected font files are outside their plugin package and were omitted.',
			)
	}

	if (state.icons) {
		const icons: Record<string, PortableAssetPath> = {}
		const drawables: Record<string, PortableAssetPath> = {}
		const iconEntries = Object.entries(state.icons.icons)
		const drawableEntries = Object.entries(state.icons.drawables)
		for (const [name, path] of iconEntries) {
			const ref = toPortablePath(path, state.icons.plugin)
			if (ref) icons[name] = ref
		}
		for (const [name, path] of drawableEntries) {
			const ref = toPortablePath(path, state.icons.plugin)
			if (ref) drawables[name] = ref
		}
		if (
			Object.keys(icons).length === iconEntries.length &&
			Object.keys(drawables).length === drawableEntries.length
		) {
			appearance.icons = {
				plugin: state.icons.plugin,
				group: state.icons.group,
				pack: state.icons.pack,
				icons,
				drawables,
			}
		} else {
			limitations.push(
				'The selected icon pack contains files outside its plugin package and was omitted.',
			)
		}
	}

	if (state.emoji) {
		const images = state.emoji.images
			? toPortablePath(state.emoji.images, state.emoji.plugin)
			: undefined
		const font =
			state.emoji.font === 'system'
				? 'system'
				: state.emoji.font
					? toPortablePath(state.emoji.font, state.emoji.plugin)
					: undefined
		if ((!state.emoji.images || images) && (!state.emoji.font || font)) {
			const emojis: EmojiSelectionBackup = {
				plugin: state.emoji.plugin,
				group: state.emoji.group,
				pack: state.emoji.pack,
				...(images ? { images } : {}),
				...(font ? { font } : {}),
			}
			appearance.emojis = emojis
		} else {
			limitations.push(
				'The selected emoji pack contains files outside its plugin package and was omitted.',
			)
		}
	}

	return appearance
}
