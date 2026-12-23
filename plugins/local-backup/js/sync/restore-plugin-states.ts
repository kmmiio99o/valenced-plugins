import { callNativeMethod } from '@valenced/modules/native'
import { internalPlugins } from './registry'
import type { PluginApi } from '@valenced/plugins/types'
import type { LocalBackup } from '../types'

export async function restorePluginStates(
	api: PluginApi,
	backup: LocalBackup,
	archivedPluginIds: Set<string>,
	issues: string[],
): Promise<void> {
	const internal = internalPlugins(api)
	// Disabling can cascade to dependents; re-enable requested plugins afterward.
	for (const enabled of [false, true]) {
		for (const [id, pluginBackup] of Object.entries(backup.plugins)) {
			if (pluginBackup.enabled !== enabled) continue
			const plugin = internal.pList.get(id)
			if (!plugin) {
				if (archivedPluginIds.has(id) || pluginBackup.source?.repo) {
					try {
						await callNativeMethod('valenced.plugins.setEnabled', [
							id,
							enabled,
							false,
						])
					} catch (error) {
						issues.push(
							`Plugin "${id}" enabled state could not be restored: ${error instanceof Error ? error.message : String(error)}`,
						)
					}
					continue
				}
				issues.push(
					`Plugin "${id}" enabled state was skipped because the plugin is unavailable.`,
				)
				continue
			}
			if (internal.isPluginEnabledInActiveSlot(plugin) === enabled) continue
			try {
				if (enabled) await internal.enablePluginInActiveSlot(plugin)
				else await internal.disablePluginInActiveSlot(plugin)
			} catch (error) {
				issues.push(
					`Plugin "${id}" enabled state could not be restored: ${error instanceof Error ? error.message : String(error)}`,
				)
			}
		}
	}
}
