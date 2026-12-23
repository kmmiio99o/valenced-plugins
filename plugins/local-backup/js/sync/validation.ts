import {
	BACKUP_SCHEMA,
	BACKUP_VERSION,
	SUPPORTED_BACKUP_VERSIONS,
} from '../types'
import { LEGACY_THEMES_PLUGIN_ID } from './legacy-theme-assets'
import { safePluginId, safeRelativePath } from './portable-path'
import { isRecord } from './registry'
import { isAppearance } from './validation-assets'
import type { LocalBackup } from '../types'

export function parseRepoUrl(url: string): string {
	const parsed = new URL(url)
	if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
		throw new Error(`Unsupported repository URL protocol: ${parsed.protocol}`)
	}
	return parsed.toString().replace(/\/$/, '')
}

export function validateBackup(value: unknown): LocalBackup {
	if (
		!isRecord(value) ||
		value.schema !== BACKUP_SCHEMA ||
		typeof value.version !== 'number' ||
		!SUPPORTED_BACKUP_VERSIONS.some(version => version === value.version)
	) {
		throw new Error(
			`Unsupported backup file. Expected ${BACKUP_SCHEMA} version ${BACKUP_VERSION}.`,
		)
	}
	if (
		typeof value.exportedAt !== 'string' ||
		!Number.isFinite(Date.parse(value.exportedAt)) ||
		!Array.isArray(value.repositories) ||
		!isRecord(value.plugins) ||
		!isAppearance(value.appearance) ||
		!isRecord(value.experiments) ||
		!Array.isArray(value.limitations) ||
		!value.limitations.every(item => typeof item === 'string')
	)
		throw new Error('Backup file is missing valid required data.')

	for (const [id, plugin] of Object.entries(value.plugins)) {
		if (
			!safePluginId(id) ||
			!isRecord(plugin) ||
			!isRecord(plugin.manifest) ||
			plugin.manifest.id !== id ||
			typeof plugin.version !== 'string' ||
			!plugin.version ||
			typeof plugin.enabled !== 'boolean' ||
			(plugin.binary !== undefined && plugin.binary !== true) ||
			(plugin.assets !== undefined &&
				(value.version < BACKUP_VERSION ||
					id !== LEGACY_THEMES_PLUGIN_ID ||
					!Array.isArray(plugin.assets) ||
					!isRecord(plugin.settings) ||
					!isRecord(plugin.settings.fonts) ||
					!plugin.assets.every(
						(asset: unknown) =>
							typeof asset === 'string' &&
							asset.startsWith('fonts/') &&
							safeRelativePath(asset),
					) ||
					new Set(plugin.assets).size !== plugin.assets.length)) ||
			(plugin.settings !== undefined && !isRecord(plugin.settings))
		)
			throw new Error(`Invalid plugin entry "${id}" in backup.`)
		const source = plugin.source
		if (
			source !== null &&
			(!isRecord(source) ||
				(source.repo !== null && typeof source.repo !== 'string') ||
				typeof source.channel !== 'string' ||
				typeof source.held !== 'boolean')
		)
			throw new Error(`Plugin "${id}" has invalid source data.`)
		if (plugin.binary === true && (!isRecord(source) || source.repo !== null))
			throw new Error(`Plugin "${id}" contains invalid embedded code metadata.`)
		if (isRecord(source) && typeof source.repo === 'string') {
			try {
				parseRepoUrl(source.repo)
			} catch {
				throw new Error(`Plugin "${id}" has an invalid repository source URL.`)
			}
		}
	}

	for (const repo of value.repositories) {
		if (
			!isRecord(repo) ||
			typeof repo.url !== 'string' ||
			typeof repo.enabled !== 'boolean'
		) {
			throw new Error('Backup contains an invalid repository entry.')
		}
		try {
			parseRepoUrl(repo.url)
		} catch {
			throw new Error(`Backup contains an invalid repository URL: ${repo.url}`)
		}
	}

	for (const [id, descriptor] of Object.entries(value.experiments)) {
		if (
			!/^\d+$/.test(id) ||
			!isRecord(descriptor) ||
			typeof descriptor.type !== 'string' ||
			!descriptor.type ||
			(descriptor.bucket !== null &&
				(typeof descriptor.bucket !== 'number' ||
					!Number.isFinite(descriptor.bucket)))
		)
			throw new Error(`Invalid experiment override "${id}" in backup.`)
	}
	return value as unknown as LocalBackup
}
