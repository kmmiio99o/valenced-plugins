import { pluginDistDirFor } from '@valenced/plugins/constants'
import { isRecord } from './registry'
import type { PortableAssetPath } from '../types'

export function safePluginId(id: string): boolean {
	return /^[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?$/.test(id)
}

export function safeRelativePath(path: string): boolean {
	return (
		path.length > 0 &&
		!path.includes('\\') &&
		!path.includes('\0') &&
		path
			.split('/')
			.every(segment => segment !== '' && segment !== '.' && segment !== '..')
	)
}

export function toPortablePath(
	path: string,
	pluginId: string,
): PortableAssetPath | null {
	if (!safePluginId(pluginId)) return null
	const root = pluginDistDirFor(pluginId).replace(/\/+$/, '')
	const prefix = `${root}/`
	if (!path.startsWith(prefix)) return null
	const relativePath = path.slice(prefix.length)
	return safeRelativePath(relativePath)
		? { plugin: pluginId, path: relativePath }
		: null
}

export function fromPortablePath(path: PortableAssetPath): string {
	if (!safePluginId(path.plugin) || !safeRelativePath(path.path)) {
		throw new Error(`Invalid portable asset path for plugin "${path.plugin}"`)
	}
	return `${pluginDistDirFor(path.plugin)}/${path.path}`
}

export function isPortablePath(value: unknown): value is PortableAssetPath {
	return (
		isRecord(value) &&
		typeof value.plugin === 'string' &&
		safePluginId(value.plugin) &&
		typeof value.path === 'string' &&
		safeRelativePath(value.path)
	)
}
