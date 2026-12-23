import { isPortablePath } from './portable-path'
import { isRecord } from './registry'
import type { BackgroundBackup } from '../types'

export function isStringRecord(
	value: unknown,
): value is Record<string, string> {
	return (
		isRecord(value) &&
		Object.values(value).every(item => typeof item === 'string')
	)
}

export function isThemeColors(value: unknown): boolean {
	if (!isRecord(value)) return false
	if ('raw' in value && !isStringRecord(value.raw)) return false
	if ('semantic' in value) {
		if (!isRecord(value.semantic)) return false
		if (!Object.values(value.semantic).every(isStringRecord)) return false
	}
	return true
}

export function validUrl(value: string): boolean {
	try {
		const url = new URL(value)
		return url.protocol === 'https:' || url.protocol === 'http:'
	} catch {
		return false
	}
}

export function isBackgroundPath(value: unknown): boolean {
	return (
		isPortablePath(value) ||
		(isRecord(value) && typeof value.url === 'string' && validUrl(value.url))
	)
}

export function isBackground(value: unknown): value is BackgroundBackup | null {
	if (value === null) return true
	if (
		!isRecord(value) ||
		!['theme', 'custom', 'none'].includes(String(value.source))
	)
		return false
	if (
		'path' in value &&
		value.path !== undefined &&
		!isBackgroundPath(value.path)
	)
		return false
	if ('archivePath' in value && value.archivePath !== 'assets/background')
		return false
	return ['opacity', 'blur', 'dimming'].every(
		key =>
			!(key in value) ||
			(typeof value[key] === 'number' && Number.isFinite(value[key])),
	)
}

export function isFontPath(value: unknown): boolean {
	return value === 'system-ui' || isPortablePath(value)
}

export function isEmojiFontPath(value: unknown): boolean {
	return value === 'system' || isPortablePath(value)
}
