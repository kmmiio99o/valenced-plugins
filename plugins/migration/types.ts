import type { Plugin } from '@valenced/plugins/types'

export const OLD_REPOSITORY_URL = 'https://plugins.val.kmmiio99o.dev/index.json'
export const NEW_REPOSITORY_URL = 'https://plugins.val.zaveqo.zip/index.json'

export const PLUGINS = [
	{
		oldId: 'dev.kmmiio99o.custom.rpc',
		newId: 'dev.zaveqo.custom.rpc',
		name: 'Custom RPC',
	},
	{
		oldId: 'dev.kmmiio99o.custom-app-icons',
		newId: 'dev.zaveqo.custom-app-icons',
		name: 'Custom App Icons',
	},
	{
		oldId: 'dev.kmmiio99o.imessage-context-menu',
		newId: 'dev.zaveqo.imessage-context-menu',
		name: 'Message Context Menu',
	},
	{
		oldId: 'dev.kmmiio99o.material-you-expressive',
		newId: 'dev.zaveqo.material-you-expressive',
		name: 'Material You Expressive',
	},
	{
		oldId: 'dev.kmmiio99o.song-spotlight',
		newId: 'dev.zaveqo.song-spotlight',
		name: 'Song Spotlight',
	},
] as const

export type RegisteredPlugin = Plugin<any, any>
export type MigrationActionSheetActions =
	typeof import('@valenced/discord/actions').ActionSheetActionCreators
export type PluginSettings = Record<string, unknown>

export interface PluginSource {
	repo: string | null
	channel: string
	held: boolean
}

export interface PluginMeta {
	source?: PluginSource | null
}

export interface SameIdPlugin {
	id: string
	name: string
	plugin: RegisteredPlugin
	source: PluginSource
}

export interface Repo {
	url: string
	enabled: boolean
	internal: boolean
}

export interface RepoPlugin {
	id: string
}

export interface InstallPlan {
	actions: Array<{ id: string }>
	warnings: Array<{ type: string; message: string }>
}

export interface Registry {
	pList: Map<string, RegisteredPlugin>
	getInternalPluginMeta(plugin: RegisteredPlugin): PluginMeta
	getPluginDependents(
		plugin: RegisteredPlugin,
		includeOptionals?: boolean,
	): RegisteredPlugin[]
	isPluginEnabledByDefault(plugin: RegisteredPlugin): boolean
	isPluginEnabledInActiveSlot(plugin: RegisteredPlugin): boolean
	isPluginRequiredByUserInActiveSlot(plugin: RegisteredPlugin): boolean
	enablePluginInActiveSlot(plugin: RegisteredPlugin): Promise<void>
	disablePluginInActiveSlot(plugin: RegisteredPlugin): Promise<void>
}

export interface Repositories {
	listRepos(): Promise<Repo[]>
	setRepos(repos: Array<{ url: string; enabled: boolean }>): Promise<null>
	refreshRepo(url: string): Promise<Repo>
	listRepoPlugins(url: string): Promise<RepoPlugin[]>
	planInstall(
		id: string,
		options: {
			targets: Record<string, { repo: string; channel?: string }>
			skipMissingOptionals: boolean
		},
	): Promise<InstallPlan>
	installFromRepo(plan: InstallPlan): Promise<{
		installed: string[]
		pending: string[]
		skipped: string[]
	}>
	setPluginHeld(id: string, held: boolean): Promise<unknown>
}

export interface ExternalPlugins {
	uninstallExternalPlugin(plugin: RegisteredPlugin): Promise<void>
	resyncPluginSources(): Promise<void>
}

export interface MigrationApis {
	internal: Registry
	repositories: Repositories
	externalPlugins: ExternalPlugins
}

export interface LegacyPlugin {
	mapping: (typeof PLUGINS)[number]
	plugin: RegisteredPlugin
}

export interface MigrationTargets {
	oldRepositoryConfigured: boolean
	legacyPlugins: LegacyPlugin[]
	sameIdPlugins: SameIdPlugin[]
	plans: Map<string, InstallPlan>
	sameIdPlans: Map<string, InstallPlan>
}

export interface MigrationResult {
	migrated: string[]
	pending: string[]
	repositoryKeptFor: string[]
	oldRepositoryRemoved: boolean
}
