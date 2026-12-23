import { internalPlugins, repositories } from './registry'
import { recordAppearanceReload, restoreAppearance } from './restore-appearance'
import { restoreArchive } from './restore-archive'
import { restoreExperiments } from './restore-experiments'
import { installOrUpdatePlugins } from './restore-plugin-install'
import { restorePluginSettings } from './restore-plugin-settings'
import { restorePluginStates } from './restore-plugin-states'
import {
	emptyCounts,
	enableRepositoriesForRestore,
	repositoryRestoreTargets,
	restoreRepositories,
} from './restore-repositories'
import { validateBackup } from './validation'
import type { PluginApi } from '@valenced/plugins/types'
import type { BackupSelection, RestoreReport } from '../types'

export async function restoreBackup(
	api: PluginApi,
	untrustedBackup: unknown,
	selection: BackupSelection,
	archiveToken?: string,
): Promise<RestoreReport> {
	const backup = validateBackup(untrustedBackup)
	const issues: string[] = []
	const notes: string[] = []
	const counts = emptyCounts()
	let refreshedRepos = new Set<string>()
	let repositoriesEnabledForRestore = false
	const restoresAppearance =
		selection.themes || selection.fonts || selection.icons || selection.emojis
	const repoApi =
		selection.plugins || restoresAppearance ? repositories(api) : null
	const previousRepos = repoApi
		? (await repoApi.listRepos())
				.filter(repo => !repo.internal)
				.map(repo => ({ url: repo.url, enabled: repo.enabled }))
		: []
	const repositoriesToRestore = repositoryRestoreTargets(
		previousRepos,
		selection.repositories ? backup.repositories : [],
	)

	try {
		const archived = await restoreArchive(api, backup, selection, archiveToken)
		const archivedPluginIds = archived.plugins
		const restoredPluginDataIds = archived.pluginData
		const archivedBackgroundPath = archived.backgroundPath
		notes.push(...archived.notes)

		if (selection.repositories) {
			try {
				refreshedRepos = await restoreRepositories(api, backup, issues)
				counts.repositories = backup.repositories.length
			} catch (error) {
				issues.push(
					`Repositories could not be restored: ${error instanceof Error ? error.message : String(error)}`,
				)
			}
		}
		if (selection.plugins) {
			refreshedRepos = await enableRepositoriesForRestore(
				api,
				backup,
				refreshedRepos,
				issues,
			)
			repositoriesEnabledForRestore = true
			await installOrUpdatePlugins(
				api,
				backup,
				refreshedRepos,
				archivedPluginIds,
				issues,
			)
			await restorePluginSettings(
				api,
				backup,
				restoredPluginDataIds,
				archiveToken,
				issues,
			)
			await restorePluginStates(api, backup, archivedPluginIds, issues)
			const pluginRegistry = internalPlugins(api)
			counts.plugins = Object.keys(backup.plugins).filter(
				id => pluginRegistry.pList.has(id) || archivedPluginIds.has(id),
			).length
			counts.enabledPlugins = Object.entries(backup.plugins).filter(
				([id, plugin]) =>
					plugin.enabled &&
					(pluginRegistry.pList.has(id) || archivedPluginIds.has(id)),
			).length
		}
		if (restoresAppearance) {
			if (!repositoriesEnabledForRestore) {
				refreshedRepos = await enableRepositoriesForRestore(
					api,
					backup,
					refreshedRepos,
					issues,
				)
				repositoriesEnabledForRestore = true
			}
			const appearanceChanged = await restoreAppearance(
				api,
				backup,
				selection,
				archivedBackgroundPath,
				issues,
			)
			if (appearanceChanged) recordAppearanceReload(api, notes, issues)
			counts.themes =
				selection.themes &&
				(backup.appearance.themes.colors !== null ||
					backup.appearance.themes.background !== null)
					? 1
					: 0
			counts.fonts =
				selection.fonts && backup.appearance.fonts
					? Object.keys(backup.appearance.fonts.families).length
					: 0
			counts.icons = selection.icons && backup.appearance.icons ? 1 : 0
			counts.emojis = selection.emojis && backup.appearance.emojis ? 1 : 0
		}
		if (selection.experiments) {
			await restoreExperiments(api, backup.experiments, issues)
			counts.experiments = Object.keys(backup.experiments).length
		}
	} finally {
		if (repoApi) {
			try {
				await repoApi.setRepos([...repositoriesToRestore.values()])
			} catch (error) {
				issues.push(
					`Repository enabled states could not be restored: ${error instanceof Error ? error.message : String(error)}`,
				)
			}
		}
	}
	return { counts, issues, notes }
}
