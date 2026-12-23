import { isPortablePath, safePluginId } from './portable-path'
import { isRecord } from './registry'
import {
	isBackground,
	isEmojiFontPath,
	isFontPath,
	isThemeColors,
} from './validation-primitives'
import type {
	EmojiSelectionBackup,
	IconsSelectionBackup,
	LocalBackup,
} from '../types'

export function isFontSelection(value: unknown): boolean {
	if (!isRecord(value) || !isRecord(value.families)) return false
	return Object.values(value.families).every(font => {
		if (
			!isRecord(font) ||
			typeof font.plugin !== 'string' ||
			!safePluginId(font.plugin) ||
			typeof font.group !== 'string' ||
			typeof font.pack !== 'string' ||
			!Array.isArray(font.variants)
		)
			return false
		return font.variants.every(
			variant =>
				isRecord(variant) &&
				isFontPath(variant.path) &&
				typeof variant.weight === 'number' &&
				Number.isFinite(variant.weight) &&
				typeof variant.italic === 'boolean' &&
				isRecord(variant.axes) &&
				Object.values(variant.axes).every(
					axis => typeof axis === 'number' && Number.isFinite(axis),
				),
		)
	})
}

export function isIconsSelection(
	value: unknown,
): value is IconsSelectionBackup | null {
	if (value === null) return true
	return (
		isRecord(value) &&
		typeof value.plugin === 'string' &&
		safePluginId(value.plugin) &&
		typeof value.group === 'string' &&
		typeof value.pack === 'string' &&
		isRecord(value.icons) &&
		Object.values(value.icons).every(isPortablePath) &&
		isRecord(value.drawables) &&
		Object.values(value.drawables).every(isPortablePath)
	)
}

export function isEmojiSelection(
	value: unknown,
): value is EmojiSelectionBackup | null {
	if (value === null) return true
	return (
		isRecord(value) &&
		typeof value.plugin === 'string' &&
		safePluginId(value.plugin) &&
		typeof value.group === 'string' &&
		typeof value.pack === 'string' &&
		(!('images' in value) || isPortablePath(value.images)) &&
		(!('font' in value) || isEmojiFontPath(value.font))
	)
}

export function isAppearance(value: unknown): boolean {
	if (!isRecord(value) || !isRecord(value.themes)) return false
	const colors = value.themes.colors
	if (
		colors !== null &&
		(!isRecord(colors) ||
			typeof colors.plugin !== 'string' ||
			!safePluginId(colors.plugin) ||
			typeof colors.group !== 'string' ||
			typeof colors.theme !== 'string' ||
			!isThemeColors(colors.values))
	)
		return false
	if (!isBackground(value.themes.background)) return false
	return (
		isFontSelectionOrNull(value.fonts) &&
		isIconsSelection(value.icons) &&
		isEmojiSelection(value.emojis)
	)
}

export function isFontSelectionOrNull(
	value: unknown,
): value is LocalBackup['appearance']['fonts'] {
	return value === null || isFontSelection(value)
}
