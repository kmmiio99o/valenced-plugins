/// <reference types="@valenced/types/hidden" />

import { getJsonStorage, pluginStoragePathFor } from '@valenced/json-storage'
import { OLD_REPOSITORY_URL, PLUGINS } from './types'
import type { JsonStorage } from '@valenced/json-storage'
import type {
	PluginApi,
	PluginApiExtensionsOptions,
} from '@valenced/plugins/types'
import type {
	LegacyPlugin,
	MigrationApis,
	PluginSettings,
	RegisteredPlugin,
	SameIdPlugin,
} from './types'

export const HIDDEN_API_PLUGIN_ID = 'valenced.api.hidden'

function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isJsonStorage(value: unknown): value is JsonStorage<PluginSettings> {
	return (
		isRecord(value) &&
		typeof value.exists === 'function' &&
		typeof value.get === 'function' &&
		typeof value.set === 'function' &&
		typeof value.delete === 'function'
	)
}

export function getMigrationApis<O extends PluginApiExtensionsOptions>(
	api: PluginApi<O>,
): MigrationApis | undefined {
	const hidden = api.unscoped.hidden
	if (!hidden) return undefined

	const { internal, repositories, externalPlugins } = hidden.plugins
	if (
		!(internal.pList instanceof Map) ||
		typeof internal.getInternalPluginMeta !== 'function' ||
		typeof internal.getPluginDependents !== 'function' ||
		typeof internal.isPluginEnabledByDefault !== 'function' ||
		typeof internal.isPluginEnabledInActiveSlot !== 'function' ||
		typeof internal.isPluginRequiredByUserInActiveSlot !== 'function' ||
		typeof internal.enablePluginInActiveSlot !== 'function' ||
		typeof internal.disablePluginInActiveSlot !== 'function' ||
		typeof repositories.listRepos !== 'function' ||
		typeof repositories.setRepos !== 'function' ||
		typeof repositories.refreshRepo !== 'function' ||
		typeof repositories.listRepoPlugins !== 'function' ||
		typeof repositories.planInstall !== 'function' ||
		typeof repositories.installFromRepo !== 'function' ||
		typeof repositories.setPluginHeld !== 'function' ||
		typeof externalPlugins.uninstallExternalPlugin !== 'function' ||
		typeof externalPlugins.resyncPluginSources !== 'function'
	) {
		throw new Error('Valenced plugin migration APIs are unavailable.')
	}

	return {
		internal: internal as unknown as MigrationApis['internal'],
		repositories: repositories as unknown as MigrationApis['repositories'],
		externalPlugins:
			externalPlugins as unknown as MigrationApis['externalPlugins'],
	}
}

export function normalizeUrl(url: string): string {
	return new URL(url).toString().replace(/\/$/, '')
}

export function getPluginStorage(
	plugin: RegisteredPlugin | undefined,
	id: string,
): JsonStorage<PluginSettings> {
	const pluginApi: unknown = plugin?.api
	if (isRecord(pluginApi) && isJsonStorage(pluginApi.jsonStorage))
		return pluginApi.jsonStorage

	return getJsonStorage<PluginSettings>(pluginStoragePathFor(id))
}

export function getLegacyPlugins(apis: MigrationApis): LegacyPlugin[] {
	return PLUGINS.flatMap(mapping => {
		const plugin = apis.internal.pList.get(mapping.oldId)
		return plugin ? [{ mapping, plugin }] : []
	})
}

export function getSameIdPlugins(
	apis: MigrationApis,
	excludedIds = new Set<string>(),
): SameIdPlugin[] {
	return [...apis.internal.pList.entries()].flatMap(([id, plugin]) => {
		if (!id.startsWith('dev.zaveqo.') || excludedIds.has(id)) return []
		const source = apis.internal.getInternalPluginMeta(plugin).source
		if (!source?.repo || normalizeUrl(source.repo) !== OLD_REPOSITORY_URL)
			return []
		return [{ id, name: plugin.manifest.name, plugin, source }]
	})
}

export async function disableTemporaryDeveloperMode(
	apis: MigrationApis,
	shouldPreserve: boolean,
): Promise<'disabled' | 'preserved' | 'required'> {
	const hiddenPlugin = apis.internal.pList.get(HIDDEN_API_PLUGIN_ID)
	if (!hiddenPlugin || !apis.internal.isPluginEnabledInActiveSlot(hiddenPlugin))
		return 'disabled'
	if (
		shouldPreserve ||
		apis.internal.isPluginRequiredByUserInActiveSlot(hiddenPlugin) ||
		apis.internal.isPluginEnabledByDefault(hiddenPlugin)
	) {
		return 'preserved'
	}

	const hasEnabledDependents = apis.internal
		.getPluginDependents(hiddenPlugin, true)
		.some(dependent => apis.internal.isPluginEnabledInActiveSlot(dependent))
	if (hasEnabledDependents) return 'required'

	await apis.internal.disablePluginInActiveSlot(hiddenPlugin)
	return 'disabled'
}
