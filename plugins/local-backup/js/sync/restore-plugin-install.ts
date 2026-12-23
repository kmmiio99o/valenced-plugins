import { formatVersion } from '@valenced/plugins/utils'
import { internalPlugins, repositories } from './registry'
import { parseRepoUrl } from './validation'
import type { PluginApi } from '@valenced/plugins/types'
import type { LocalBackup } from '../types'

export async function installOrUpdatePlugins(
	api: PluginApi,
	backup: LocalBackup,
	refreshedRepos: Set<string>,
	archivedPluginIds: Set<string>,
	issues: string[],
): Promise<void> {
	const internal = internalPlugins(api)
	const repoApi = repositories(api)
	for (const [id, pluginBackup] of Object.entries(backup.plugins)) {
		const current = internal.pList.get(id)
		const source = pluginBackup.source
		if (!source?.repo) {
			if (archivedPluginIds.has(id)) continue
			if (!current) {
				issues.push(
					`Plugin "${id}" is not installed and has no repository source or embedded code.`,
				)
			} else if (
				formatVersion(current.manifest.version) !== pluginBackup.version
			) {
				issues.push(
					`Plugin "${id}" is sideloaded; its code version cannot be restored from this backup.`,
				)
			}
			continue
		}

		const currentSource =
			current && internal.getInternalPluginMeta(current).source
		const needsInstall =
			!current ||
			formatVersion(current.manifest.version) !== pluginBackup.version ||
			currentSource?.repo !== source.repo ||
			currentSource?.channel !== source.channel
		if (!needsInstall) continue

		try {
			const repo = parseRepoUrl(source.repo)
			if (!refreshedRepos.has(repo)) await repoApi.refreshRepo(repo)
			const plan = await repoApi.planInstall(id, {
				targets: {
					[id]: {
						repo,
						channel: source.channel,
						version: pluginBackup.version,
					},
				},
				skipMissingOptionals: true,
			})
			const result = await repoApi.installFromRepo(plan)
			if (result.pending.includes(id)) {
				issues.push(
					`Plugin "${id}" will finish installing after Valenced restarts.`,
				)
			} else {
				const installed = internal.pList.get(id)
				const installedSource =
					installed && internal.getInternalPluginMeta(installed).source
				if (
					!installed ||
					formatVersion(installed.manifest.version) !== pluginBackup.version ||
					installedSource?.repo !== repo ||
					installedSource?.channel !== source.channel
				) {
					issues.push(
						`Plugin "${id}" did not reach the requested version and repository state from ${repo}.`,
					)
				}
			}
		} catch (error) {
			issues.push(
				`Plugin "${id}" could not be installed: ${error instanceof Error ? error.message : String(error)}`,
			)
		}
	}
}
