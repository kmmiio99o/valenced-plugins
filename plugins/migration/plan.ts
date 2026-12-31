import { getLegacyPlugins, getSameIdPlugins, normalizeUrl } from './api'
import { NEW_REPOSITORY_URL, OLD_REPOSITORY_URL } from './types'
import type { InstallPlan, MigrationApis, MigrationTargets } from './types'

function blockingWarnings(plan: InstallPlan): string[] {
	return plan.warnings
		.filter(warning =>
			['breaks', 'conflict', 'downgrade', 'unavailable', 'unresolved'].includes(
				warning.type,
			),
		)
		.map(warning => warning.message)
}

async function createPlan(
	apis: MigrationApis,
	id: string,
	channel: string | undefined,
	name: string,
	requireAction: boolean,
): Promise<InstallPlan> {
	const plan = await apis.repositories.planInstall(id, {
		targets: {
			[id]: {
				repo: NEW_REPOSITORY_URL,
				...(channel ? { channel } : {}),
			},
		},
		skipMissingOptionals: true,
	})
	const blockers = blockingWarnings(plan)
	if (blockers.length)
		throw new Error(`Could not safely plan ${name}: ${blockers.join('; ')}`)
	if (requireAction && !plan.actions.some(action => action.id === id)) {
		throw new Error(
			`Could not create an update plan for ${name} from the new repository.`,
		)
	}
	if (
		!plan.actions.some(action => action.id === id) &&
		!apis.internal.pList.has(id)
	) {
		throw new Error(`Could not resolve ${name} in the new repository.`)
	}
	return plan
}

export async function prepareMigration(
	apis: MigrationApis,
): Promise<MigrationTargets> {
	const reposBefore = await apis.repositories.listRepos()
	const externalRepos = reposBefore
		.filter(repo => !repo.internal)
		.map(repo => ({ url: repo.url, enabled: repo.enabled }))
	const oldRepositoryConfigured = externalRepos.some(
		repo => normalizeUrl(repo.url) === OLD_REPOSITORY_URL,
	)
	const newRepo = externalRepos.find(
		repo => normalizeUrl(repo.url) === NEW_REPOSITORY_URL,
	)
	if (newRepo) newRepo.enabled = true
	else externalRepos.push({ url: NEW_REPOSITORY_URL, enabled: true })

	await apis.repositories.setRepos(externalRepos)
	await apis.repositories.refreshRepo(NEW_REPOSITORY_URL)

	const repositoryIds = new Set(
		(await apis.repositories.listRepoPlugins(NEW_REPOSITORY_URL)).map(
			plugin => plugin.id,
		),
	)
	const legacyPlugins = getLegacyPlugins(apis)
	const sameIdPlugins = getSameIdPlugins(
		apis,
		new Set(legacyPlugins.map(({ mapping }) => mapping.newId)),
	)
	const missingNames = [
		...legacyPlugins
			.filter(({ mapping }) => !repositoryIds.has(mapping.newId))
			.map(({ mapping }) => mapping.name),
		...sameIdPlugins
			.filter(({ id }) => !repositoryIds.has(id))
			.map(({ name }) => name),
	]
	if (missingNames.length)
		throw new Error(
			`The new repository is missing: ${missingNames.join(', ')}. No old plugins were removed.`,
		)

	const plans = new Map<string, InstallPlan>()
	for (const { mapping, plugin } of legacyPlugins) {
		const source = apis.internal.getInternalPluginMeta(plugin).source
		const target = apis.internal.pList.get(mapping.newId)
		const targetSource = target
			? apis.internal.getInternalPluginMeta(target).source
			: undefined
		const plan = await createPlan(
			apis,
			mapping.newId,
			source?.channel,
			mapping.name,
			Boolean(
				targetSource?.repo &&
					normalizeUrl(targetSource.repo) === OLD_REPOSITORY_URL,
			),
		)
		plans.set(mapping.oldId, plan)
	}

	const sameIdPlans = new Map<string, InstallPlan>()
	for (const { id, name, source } of sameIdPlugins) {
		sameIdPlans.set(id, await createPlan(apis, id, source.channel, name, true))
	}

	return {
		oldRepositoryConfigured,
		legacyPlugins,
		sameIdPlugins,
		plans,
		sameIdPlans,
	}
}
