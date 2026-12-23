import { fromPortablePath, isPortablePath } from './portable-path'
import { internalPlugins } from './registry'
import type { PluginApi } from '@valenced/plugins/types'
import type { PortableAssetPath } from '../types'

export function providerAvailable(api: PluginApi, id: string): boolean {
	const plugin = internalPlugins(api).pList.get(id)
	return Boolean(
		plugin && internalPlugins(api).isPluginEnabledInActiveSlot(plugin),
	)
}

export function restoreAssetPath(
	value: PortableAssetPath | { url: string },
): string {
	return isPortablePath(value) ? fromPortablePath(value) : value.url
}
