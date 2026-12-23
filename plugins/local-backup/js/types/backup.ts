import type { PluginManifest } from '@valenced/plugins/types'
import type { BackupAppearance } from './appearance'
import type { BACKUP_SCHEMA, BackupVersion } from './constants'

export interface RepoBackup {
	url: string
	enabled: boolean
}

export interface PluginSourceBackup {
	repo: string | null
	channel: string
	held: boolean
}

export interface PluginBackup {
	manifest: PluginManifest
	version: string
	source: PluginSourceBackup | null
	enabled: boolean
	binary?: true
	assets?: string[]
	settings?: Record<string, unknown>
}

export interface ExperimentOverrideBackup {
	type: string
	bucket: number | null
}

export interface LocalBackup {
	schema: typeof BACKUP_SCHEMA
	version: BackupVersion
	exportedAt: string
	repositories: RepoBackup[]
	plugins: Record<string, PluginBackup>
	appearance: BackupAppearance
	experiments: Record<string, ExperimentOverrideBackup>
	limitations: string[]
}

export interface BackupCounts {
	plugins: number
	enabledPlugins: number
	repositories: number
	themes: number
	icons: number
	emojis: number
	fonts: number
	experiments: number
}

export interface RestoreReport {
	counts: BackupCounts
	issues: string[]
	notes: string[]
}

export interface BackupArchiveImport {
	token: string
	contents: string
}

export interface BackupArchiveFiles {
	plugins: string[]
	pluginData: string[]
	backgroundPath: string | null
}
