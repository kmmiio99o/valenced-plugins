export const BACKUP_SCHEMA = 'valenced.local-backup'
export const BACKUP_VERSION = 2
export const SUPPORTED_BACKUP_VERSIONS = [1, BACKUP_VERSION] as const
export type BackupVersion = (typeof SUPPORTED_BACKUP_VERSIONS)[number]

export const BACKUP_DOMAINS = [
	'plugins',
	'themes',
	'repositories',
	'icons',
	'emojis',
	'fonts',
	'experiments',
] as const

export type BackupDomain = (typeof BACKUP_DOMAINS)[number]
export type BackupSelection = Record<BackupDomain, boolean>
