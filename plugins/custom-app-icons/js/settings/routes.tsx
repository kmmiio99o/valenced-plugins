import {
	onSettingsModulesLoaded,
	refreshSettings,
	registerSettingsItem,
} from '@valenced/discord/modules/settings'
import SettingsPage from './SettingsPage'
import type { PluginApi } from '@valenced/plugins/types'
import type { Settings } from './types'

const ROUTE = 'dev.kmmiio99o.custom-app-icons.settings'

export function registerSettingsRoutes(
	cleanup: PluginApi<{ jsonStorage: Settings }>['cleanup'],
	api: PluginApi<{ jsonStorage: Settings }>,
) {
	cleanup(
		onSettingsModulesLoaded(() => {
			const unregister = registerSettingsItem(ROUTE, {
				parent: null,
				type: 'route',
				useTitle: () => 'Custom App Icons',
				screen: {
					route: ROUTE,
					getComponent: () => () => <SettingsPage api={api} />,
				},
			})

			refreshSettings()
			cleanup(() => {
				unregister()
				refreshSettings()
			})
		}),
	)
}
