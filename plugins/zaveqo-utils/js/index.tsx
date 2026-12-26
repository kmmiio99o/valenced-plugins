import { patchZaveqoUtils } from './patches'
import { configureToastApi } from './patches/spotify/discord'
import SettingsPage from './settings'
import { registerSettingsRoutes } from './settings/routes'
import {
	DefaultSettings,
	getReadAllNotificationsPluginStatus,
	normalizeSettings,
} from './settings/types'
import type { Settings } from './settings/types'

export default plugin<{ jsonStorage: Settings }>({
	jsonStorage: { load: true, default: DefaultSettings },
	async start(api) {
		const { cleanup, jsonStorage, plugin: self } = api
		if (!jsonStorage.loaded) await jsonStorage.get()
		const readAllPluginStatus = getReadAllNotificationsPluginStatus(
			api.unscoped.hidden,
		)
		configureToastApi(api.toasts)
		cleanup(
			patchZaveqoUtils(
				normalizeSettings(jsonStorage.cache),
				error => self.reportError(error),
				readAllPluginStatus,
			),
		)
		registerSettingsRoutes(cleanup, api)
	},
	SettingsComponent: SettingsPage,
})
