import {
	onSettingsModulesLoaded,
	refreshSettings,
	registerSettingsItem,
} from '@valenced/discord/modules/settings'
import FeatureSettingsPage from './FeatureSettingsPage'
import { FEATURES } from './featureCatalog'
import type { PluginApi } from '@valenced/plugins/types'
import type { Settings } from './types'

export function registerSettingsRoutes(
	cleanup: PluginApi<{ jsonStorage: Settings }>['cleanup'],
	api: PluginApi<{ jsonStorage: Settings }>,
) {
	cleanup(
		onSettingsModulesLoaded(() => {
			const unregister = FEATURES.map(feature =>
				registerSettingsItem(feature.route, {
					parent: null,
					type: 'route',
					useTitle: () => feature.title,
					screen: {
						route: feature.route,
						getComponent: () => () => (
							<FeatureSettingsPage api={api} feature={feature} />
						),
					},
				}),
			)

			refreshSettings()
			cleanup(() => {
				unregister.forEach(remove => remove())
				refreshSettings()
			})
		}),
	)
}
