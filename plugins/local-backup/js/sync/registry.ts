import { getJsonStorage, pluginStoragePathFor } from '@valenced/json-storage'
import { isRecord } from './registry-guards'
import type { JsonStorage } from '@valenced/json-storage'
import type { Plugin, PluginApi } from '@valenced/plugins/types'
import type { JsonRecord } from './registry-guards'

export { isDeveloperModeEnabled, isRecord } from './registry-guards'
export type { JsonRecord } from './registry-guards'

export type RegisteredPlugin = Plugin<any, any>

export type BackupSettings = Record<string, unknown>

export interface InternalPluginMeta {
	options?: {
		jsonStorage?: {
			file?: string
		}
	}
	source?: {
		repo: string | null
		channel: string
		held: boolean
	} | null
}

export interface PluginRegistry {
	pList: Map<string, RegisteredPlugin>
	getInternalPluginMeta(plugin: RegisteredPlugin): InternalPluginMeta
	isPluginInternal(meta: InternalPluginMeta): boolean
	isPluginStarted(plugin: RegisteredPlugin): boolean
	isPluginEnabledInActiveSlot(plugin: RegisteredPlugin): boolean
	enablePluginInActiveSlot(plugin: RegisteredPlugin): Promise<void>
	disablePluginInActiveSlot(plugin: RegisteredPlugin): Promise<void>
	runPluginLate(plugin: RegisteredPlugin): Promise<void>
}

export interface RepositoryInfo {
	url: string
	enabled: boolean
	internal: boolean
}

export interface RepositoryApi {
	listRepos(): Promise<RepositoryInfo[]>
	setRepos(repos: Array<{ url: string; enabled: boolean }>): Promise<null>
	refreshRepo(url: string): Promise<RepositoryInfo>
	planInstall(
		id: string,
		options: {
			targets: Record<
				string,
				{ repo: string; channel: string; version: string }
			>
			skipMissingOptionals: boolean
		},
	): Promise<object>
	installFromRepo(
		plan: object,
	): Promise<{ installed: string[]; pending: string[]; skipped: string[] }>
	setPluginHeld(id: string, held: boolean): Promise<unknown>
}

export function hiddenPlugins(api: PluginApi): JsonRecord {
	const unscoped: unknown = api.unscoped
	const hidden = isRecord(unscoped) ? unscoped.hidden : undefined
	const plugins = isRecord(hidden) ? hidden.plugins : undefined
	if (!isRecord(plugins))
		throw new Error('Valenced plugin internals are unavailable')
	return plugins
}

export function internalPlugins(api: PluginApi): PluginRegistry {
	const internal = hiddenPlugins(api).internal
	if (
		!isRecord(internal) ||
		!(internal.pList instanceof Map) ||
		typeof internal.getInternalPluginMeta !== 'function' ||
		typeof internal.isPluginInternal !== 'function' ||
		typeof internal.isPluginStarted !== 'function' ||
		typeof internal.isPluginEnabledInActiveSlot !== 'function' ||
		typeof internal.enablePluginInActiveSlot !== 'function' ||
		typeof internal.disablePluginInActiveSlot !== 'function' ||
		typeof internal.runPluginLate !== 'function'
	)
		throw new Error('Valenced plugin registry is unavailable')
	return internal as unknown as PluginRegistry
}

export function repositories(api: PluginApi): RepositoryApi {
	const repositoryApi = hiddenPlugins(api).repositories
	if (
		!isRecord(repositoryApi) ||
		typeof repositoryApi.listRepos !== 'function' ||
		typeof repositoryApi.setRepos !== 'function' ||
		typeof repositoryApi.refreshRepo !== 'function' ||
		typeof repositoryApi.planInstall !== 'function' ||
		typeof repositoryApi.installFromRepo !== 'function' ||
		typeof repositoryApi.setPluginHeld !== 'function'
	)
		throw new Error('Valenced repository API is unavailable')
	return repositoryApi as unknown as RepositoryApi
}

export function isJsonStorage(
	value: unknown,
): value is JsonStorage<BackupSettings> {
	return (
		isRecord(value) &&
		typeof value.exists === 'function' &&
		typeof value.get === 'function' &&
		typeof value.set === 'function' &&
		typeof value.delete === 'function'
	)
}

export function getPluginStorage(
	plugin: RegisteredPlugin | undefined,
	id: string,
	api: PluginApi,
): JsonStorage<BackupSettings> {
	const pluginApi: unknown = plugin?.api
	if (isRecord(pluginApi) && isJsonStorage(pluginApi.jsonStorage)) {
		return pluginApi.jsonStorage
	}
	const file = plugin
		? internalPlugins(api).getInternalPluginMeta(plugin).options?.jsonStorage
				?.file
		: undefined
	return getJsonStorage<BackupSettings>(
		pluginStoragePathFor(id, file ?? 'storage.json'),
	)
}

export async function readPluginSettings(
	plugin: RegisteredPlugin,
	id: string,
	api: PluginApi,
): Promise<BackupSettings | undefined> {
	const storage = getPluginStorage(plugin, id, api)
	if (!(await storage.exists())) return undefined
	const settings: unknown = await storage.get()
	if (!isRecord(settings))
		throw new Error(`Plugin "${id}" has unreadable settings storage`)
	return settings
}
