import { callNativeMethodSync } from '@valenced/modules/native'
import { internalPlugins, isRecord } from './registry'
import type { PluginApi } from '@valenced/plugins/types'
import type { ExperimentOverrideBackup } from '../types'

export interface AppearanceState {
	colors?: {
		plugin: string
		group: string
		theme: string
		values?: Record<string, unknown>
	} | null
	fonts?: {
		families: Record<
			string,
			{
				plugin: string
				group: string
				pack: string
				variants: Array<{
					path: string
					weight?: number
					italic?: boolean
					axes?: Record<string, number>
				}>
			}
		>
	} | null
	icons?: {
		plugin: string
		group: string
		pack: string
		icons: Record<string, string>
		drawables: Record<string, string>
	} | null
	emoji?: {
		plugin: string
		group: string
		pack: string
		images?: string
		font?: string
	} | null
	background?: {
		source: 'theme' | 'custom' | 'none'
		path?: string
		opacity?: number
		blur?: number
		dimming?: number
	} | null
}

export const THEMES_STATE_METHOD = 'valenced.themes.getState' as const

export function themesApiAvailable(api: PluginApi): boolean {
	const internal = internalPlugins(api)
	const plugin = internal.pList.get('valenced.api.themes')
	return Boolean(plugin && internal.isPluginEnabledInActiveSlot(plugin))
}

export function readAppearanceState(): AppearanceState {
	const parsed: unknown = JSON.parse(
		callNativeMethodSync(THEMES_STATE_METHOD, []),
	)
	if (!isRecord(parsed))
		throw new Error('Themes API returned an invalid appearance state')
	return parsed as AppearanceState
}

export function experimentOverrides(
	api: PluginApi,
): Record<string, ExperimentOverrideBackup> {
	const store: unknown = api.unscoped.discord.flux.Stores.ExperimentStore
	if (
		!isRecord(store) ||
		typeof store.getAllExperimentOverrideDescriptors !== 'function'
	) {
		throw new Error('Discord experiment override store is unavailable')
	}
	const descriptors: unknown = store.getAllExperimentOverrideDescriptors()
	if (!isRecord(descriptors))
		throw new Error('Discord returned invalid experiment overrides')

	return Object.fromEntries(
		Object.entries(descriptors).map(([id, descriptor]) => {
			if (
				!isRecord(descriptor) ||
				typeof descriptor.type !== 'string' ||
				!descriptor.type ||
				(descriptor.bucket !== null &&
					(typeof descriptor.bucket !== 'number' ||
						!Number.isFinite(descriptor.bucket)))
			) {
				throw new Error(
					`Discord returned an invalid override for experiment "${id}"`,
				)
			}
			return [id, { type: descriptor.type, bucket: descriptor.bucket }]
		}),
	)
}
