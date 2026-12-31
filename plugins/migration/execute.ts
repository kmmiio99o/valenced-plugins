import { callNativeMethod } from '@valenced/modules/native'
import { getPluginStorage, normalizeUrl } from './api'
import { OLD_REPOSITORY_URL } from './types'
import type {
	LegacyPlugin,
	MigrationApis,
	MigrationResult,
	MigrationTargets,
	PluginSettings,
	RegisteredPlugin,
} from './types'

function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value)
}

async function copyPluginStorage(
	apis: MigrationApis,
	legacyPlugins: LegacyPlugin[],
	targetSettings: Map<string, { existed: boolean; value?: PluginSettings }>,
): Promise<void> {
	for (const { mapping, plugin } of legacyPlugins) {
		const oldStorage = getPluginStorage(plugin, mapping.oldId)
		if (!(await oldStorage.exists())) continue
		const settings = await oldStorage.get()
		if (!isRecord(settings))
			throw new Error(`Settings for ${mapping.name} could not be read.`)

		const targetStorage = getPluginStorage(
			apis.internal.pList.get(mapping.newId),
			mapping.newId,
		)
		await targetStorage.set(
			settings,
			!targetSettings.get(mapping.newId)?.existed,
		)
	}
}

async function restorePluginState(
	apis: MigrationApis,
	plugin: RegisteredPlugin,
	enabled: boolean,
): Promise<void> {
	const currentPlugin = apis.internal.pList.get(plugin.manifest.id)
	if (!currentPlugin) return
	const current = apis.internal.isPluginEnabledInActiveSlot(currentPlugin)
	if (enabled && !current)
		await apis.internal.enablePluginInActiveSlot(currentPlugin)
	else if (!enabled && current)
		await apis.internal.disablePluginInActiveSlot(currentPlugin)
}

async function restoreTargets(
	apis: MigrationApis,
	legacyPlugins: LegacyPlugin[],
	targetStates: Map<string, boolean>,
	targetSettings: Map<string, { existed: boolean; value?: PluginSettings }>,
): Promise<string[]> {
	const errors: string[] = []
	for (const { mapping } of legacyPlugins) {
		try {
			const target = apis.internal.pList.get(mapping.newId)
			await callNativeMethod('valenced.plugins.setEnabled', [
				mapping.newId,
				targetStates.get(mapping.newId) ?? false,
				false,
			])
			if (!target) continue
			const priorSettings = targetSettings.get(mapping.newId)
			if (!priorSettings) continue
			const storage = getPluginStorage(target, mapping.newId)
			if (priorSettings.existed && priorSettings.value)
				await storage.set(priorSettings.value, true)
			else if (!priorSettings.existed && (await storage.exists()))
				await storage.delete()
		} catch (error) {
			errors.push(
				`${mapping.name}: ${error instanceof Error ? error.message : String(error)}`,
			)
		}
	}
	return errors
}

async function rollback(
	apis: MigrationApis,
	targets: MigrationTargets,
	oldStates: Map<string, boolean>,
	sameIdStates: Array<{
		id: string
		name: string
		plugin: RegisteredPlugin
		enabled: boolean
		held: boolean
		source: MigrationTargets['sameIdPlugins'][number]['source']
	}>,
	targetStates: Map<string, boolean>,
	targetSettings: Map<string, { existed: boolean; value?: PluginSettings }>,
): Promise<string[]> {
	const errors: string[] = []
	for (const { plugin } of targets.legacyPlugins) {
		try {
			await restorePluginState(
				apis,
				plugin,
				oldStates.get(plugin.manifest.id) ?? false,
			)
		} catch (error) {
			errors.push(
				`${plugin.manifest.name}: ${error instanceof Error ? error.message : String(error)}`,
			)
		}
	}
	errors.push(
		...(await restoreTargets(
			apis,
			targets.legacyPlugins,
			targetStates,
			targetSettings,
		)),
	)
	for (const { id, plugin, enabled, source } of sameIdStates) {
		try {
			await restorePluginState(apis, plugin, enabled)
			await apis.repositories.setPluginHeld(id, source.held)
		} catch (error) {
			errors.push(
				`${plugin.manifest.name}: ${error instanceof Error ? error.message : String(error)}`,
			)
		}
	}
	return errors
}

async function removeLegacyPlugins(
	apis: MigrationApis,
	legacyPlugins: LegacyPlugin[],
): Promise<void> {
	const errors: string[] = []
	for (const { mapping, plugin } of legacyPlugins) {
		try {
			await apis.externalPlugins.uninstallExternalPlugin(plugin)
		} catch (error) {
			errors.push(
				`${mapping.name}: ${error instanceof Error ? error.message : String(error)}`,
			)
		}
	}
	if (errors.length)
		throw new Error(
			`Some old plugin installs could not be removed: ${errors.join('; ')}. The new plugins are installed; retry to finish cleanup.`,
		)
}

async function removeOldRepositoryIfUnused(
	apis: MigrationApis,
	oldRepositoryConfigured: boolean,
	migratingLegacyIds: Set<string>,
): Promise<{ repositoryKeptFor: string[]; oldRepositoryRemoved: boolean }> {
	const repositoryKeptFor = [...apis.internal.pList.entries()]
		.filter(([id, plugin]) => {
			if (migratingLegacyIds.has(id)) return false
			const source = apis.internal.getInternalPluginMeta(plugin).source
			return (
				source?.repo !== null &&
				source?.repo !== undefined &&
				normalizeUrl(source.repo) === OLD_REPOSITORY_URL
			)
		})
		.map(([, plugin]) => plugin.manifest.name)

	if (repositoryKeptFor.length)
		return { repositoryKeptFor, oldRepositoryRemoved: false }

	const repos = await apis.repositories.listRepos()
	await apis.repositories.setRepos(
		repos
			.filter(
				repo => !repo.internal && normalizeUrl(repo.url) !== OLD_REPOSITORY_URL,
			)
			.map(({ url, enabled }) => ({ url, enabled })),
	)
	await apis.externalPlugins.resyncPluginSources()
	return {
		repositoryKeptFor: [],
		oldRepositoryRemoved: oldRepositoryConfigured,
	}
}

export async function executeMigration(
	apis: MigrationApis,
	targets: MigrationTargets,
): Promise<MigrationResult> {
	const oldStates = new Map(
		targets.legacyPlugins.map(({ plugin }) => [
			plugin.manifest.id,
			apis.internal.isPluginEnabledInActiveSlot(plugin),
		]),
	)
	const sameIdStates = targets.sameIdPlugins.map(
		({ id, name, plugin, source }) => ({
			id,
			name,
			plugin,
			enabled: apis.internal.isPluginEnabledInActiveSlot(plugin),
			held: source.held,
			source,
		}),
	)
	const targetStates = new Map<string, boolean>()
	const targetSettings = new Map<
		string,
		{ existed: boolean; value?: PluginSettings }
	>()

	for (const { mapping } of targets.legacyPlugins) {
		const target = apis.internal.pList.get(mapping.newId)
		targetStates.set(
			mapping.newId,
			target ? apis.internal.isPluginEnabledInActiveSlot(target) : false,
		)
		const storage = getPluginStorage(target, mapping.newId)
		const existed = await storage.exists()
		if (!existed) {
			targetSettings.set(mapping.newId, { existed: false })
			continue
		}
		const value = await storage.get()
		if (!isRecord(value))
			throw new Error(`Settings for ${mapping.name} could not be read.`)
		targetSettings.set(mapping.newId, { existed: true, value })
	}

	const pending = new Set<string>()
	const migrated: string[] = []
	try {
		for (const { plugin } of targets.legacyPlugins)
			if (apis.internal.isPluginEnabledInActiveSlot(plugin))
				await apis.internal.disablePluginInActiveSlot(plugin)
		for (const { plugin } of sameIdStates)
			if (apis.internal.isPluginEnabledInActiveSlot(plugin))
				await apis.internal.disablePluginInActiveSlot(plugin)
		for (const { mapping } of targets.legacyPlugins) {
			const target = apis.internal.pList.get(mapping.newId)
			if (target && apis.internal.isPluginEnabledInActiveSlot(target))
				await apis.internal.disablePluginInActiveSlot(target)
			await callNativeMethod('valenced.plugins.setEnabled', [
				mapping.newId,
				false,
				false,
			])
		}

		await copyPluginStorage(apis, targets.legacyPlugins, targetSettings)

		for (const { mapping, plugin } of targets.legacyPlugins) {
			const plan = targets.plans.get(mapping.oldId)
			if (!plan) throw new Error(`No install plan exists for ${mapping.name}.`)
			const result = await apis.repositories.installFromRepo(plan)
			if (result.skipped.includes(mapping.newId))
				throw new Error(`${mapping.name} was skipped during installation.`)
			if (
				!result.installed.includes(mapping.newId) &&
				!result.pending.includes(mapping.newId) &&
				!apis.internal.pList.has(mapping.newId)
			) {
				throw new Error(`${mapping.name} did not finish installing.`)
			}
			if (result.pending.includes(mapping.newId)) pending.add(mapping.name)

			const source = apis.internal.getInternalPluginMeta(plugin).source
			await apis.repositories.setPluginHeld(
				mapping.newId,
				source?.held ?? false,
			)
			await callNativeMethod('valenced.plugins.setEnabled', [
				mapping.newId,
				oldStates.get(plugin.manifest.id) ?? false,
				false,
			])
			migrated.push(mapping.name)
		}

		for (const { id, name, enabled, held } of sameIdStates) {
			const plan = targets.sameIdPlans.get(id)
			if (!plan) throw new Error(`No update plan exists for ${name}.`)
			const result = await apis.repositories.installFromRepo(plan)
			if (result.skipped.includes(id))
				throw new Error(`${name} was skipped during the repository update.`)
			if (!result.installed.includes(id) && !result.pending.includes(id)) {
				throw new Error(
					`${name} did not finish updating from the new repository.`,
				)
			}
			if (result.pending.includes(id)) pending.add(name)
			await apis.repositories.setPluginHeld(id, held)
			await callNativeMethod('valenced.plugins.setEnabled', [
				id,
				enabled,
				false,
			])
			const updatedPlugin = apis.internal.pList.get(id)
			if (
				enabled &&
				updatedPlugin &&
				!apis.internal.isPluginEnabledInActiveSlot(updatedPlugin)
			) {
				await apis.internal.enablePluginInActiveSlot(updatedPlugin)
			}
			migrated.push(name)
		}
	} catch (error) {
		const rollbackErrors = await rollback(
			apis,
			targets,
			oldStates,
			sameIdStates,
			targetStates,
			targetSettings,
		)
		if (rollbackErrors.length) {
			const message = error instanceof Error ? error.message : String(error)
			throw new Error(
				`Migration failed: ${message}. Rollback was incomplete: ${rollbackErrors.join('; ')}`,
			)
		}
		throw error
	}

	const repositoryState = await removeOldRepositoryIfUnused(
		apis,
		targets.oldRepositoryConfigured,
		new Set(targets.legacyPlugins.map(({ mapping }) => mapping.oldId)),
	)
	await removeLegacyPlugins(apis, targets.legacyPlugins)
	return { migrated, pending: [...pending], ...repositoryState }
}
