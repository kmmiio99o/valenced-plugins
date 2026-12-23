import { repositories } from './registry'
import { parseRepoUrl } from './validation'
import type { PluginApi } from '@valenced/plugins/types'
import type { LocalBackup, RepoBackup, RestoreReport } from '../types'

export function repositoryRestoreTargets(
	previousRepos: Array<{ url: string; enabled: boolean }>,
	backupRepos: RepoBackup[],
): Map<string, { url: string; enabled: boolean }> {
	const targets = new Map(
		previousRepos.map(repo => [parseRepoUrl(repo.url), repo] as const),
	)
	for (const repo of backupRepos) {
		const url = parseRepoUrl(repo.url)
		if (!targets.has(url)) targets.set(url, { url, enabled: repo.enabled })
	}
	return targets
}

export function emptyCounts(): RestoreReport['counts'] {
	return {
		plugins: 0,
		enabledPlugins: 0,
		repositories: 0,
		themes: 0,
		icons: 0,
		emojis: 0,
		fonts: 0,
		experiments: 0,
	}
}

export async function restoreRepositories(
	api: PluginApi,
	backup: LocalBackup,
	issues: string[],
): Promise<Set<string>> {
	const repoApi = repositories(api)
	const current = await repoApi.listRepos()
	const merged = new Map(
		current
			.filter(repo => !repo.internal)
			.map(repo => {
				const url = parseRepoUrl(repo.url)
				return [url, { url, enabled: repo.enabled }] as const
			}),
	)
	for (const repo of backup.repositories) {
		const url = parseRepoUrl(repo.url)
		merged.set(url, { url, enabled: repo.enabled })
	}
	await repoApi.setRepos([...merged.values()])

	const refreshed = new Set<string>()
	await Promise.all(
		backup.repositories.map(async repo => {
			try {
				const url = parseRepoUrl(repo.url)
				await repoApi.refreshRepo(url)
				refreshed.add(url)
			} catch (error) {
				issues.push(
					`Repository ${repo.url} could not be refreshed: ${error instanceof Error ? error.message : String(error)}`,
				)
			}
		}),
	)
	return refreshed
}

export async function enableRepositoriesForRestore(
	api: PluginApi,
	backup: LocalBackup,
	refreshedRepos: Set<string>,
	issues: string[],
): Promise<Set<string>> {
	const repoApi = repositories(api)
	const current = await repoApi.listRepos()
	const merged = new Map(
		current
			.filter(repo => !repo.internal)
			.map(repo => {
				const url = parseRepoUrl(repo.url)
				return [url, { url, enabled: true }] as const
			}),
	)
	for (const repo of backup.repositories) {
		const url = parseRepoUrl(repo.url)
		merged.set(url, { url, enabled: true })
	}
	for (const plugin of Object.values(backup.plugins)) {
		if (!plugin.source?.repo) continue
		const url = parseRepoUrl(plugin.source.repo)
		merged.set(url, { url, enabled: true })
	}
	await repoApi.setRepos([...merged.values()])

	const refreshed = new Set(refreshedRepos)
	await Promise.all(
		[...merged.keys()]
			.filter(url => !refreshed.has(url))
			.map(async url => {
				try {
					await repoApi.refreshRepo(url)
					refreshed.add(url)
				} catch (error) {
					issues.push(
						`Repository ${url} could not be refreshed: ${error instanceof Error ? error.message : String(error)}`,
					)
				}
			}),
	)
	return refreshed
}
