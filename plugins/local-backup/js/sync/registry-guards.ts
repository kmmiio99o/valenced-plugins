import type { PluginApi } from '@valenced/plugins/types'

export type JsonRecord = Record<string, unknown>

export function isRecord(value: unknown): value is JsonRecord {
	return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function isDeveloperModeEnabled(api: PluginApi): boolean {
	const unscoped: unknown = api.unscoped
	return isRecord(unscoped) && unscoped.hidden !== undefined
}
