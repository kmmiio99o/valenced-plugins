import { Platform } from 'react-native'
import { configureNativePlugin } from './native'
import { installAppIconPatches } from './patches/appIcons'
import { registerSettingsRoutes } from './settings/routes'
import SettingsPage from './settings/SettingsPage'
import { readSettings } from './settings/types'
import { initState } from './state'
import { openMessage } from './ui/openConfirm'
import type { Settings } from './settings/types'

export default plugin<{ jsonStorage: Settings }>({
	jsonStorage: { load: true, default: readSettings({}) },
	async start(api) {
		const { cleanup, jsonStorage, plugin } = api
		configureNativePlugin(plugin.manifest.id)
		// The apply mechanism is Android's ShortcutManager; on iOS there is no
		// launcher to change (alt icons would need repackaging), so say so and
		// turn the plugin off immediately instead of leaving it half-working.
		if (Platform.OS !== 'android') {
			try {
				openMessage({
					key: 'custom-app-icons-android-only',
					title: 'Custom App Icons',
					content:
						'This plugin only works on Android, so it has been disabled.',
					buttonLabel: 'OK',
				})
			} catch (error) {
				console.log('[CustomAppIcons] could not show the notice', error)
			}
			try {
				await api.plugin.disable()
			} catch (error) {
				console.log('[CustomAppIcons] could not disable itself', error)
			}
			return
		}

		if (!jsonStorage.loaded) await jsonStorage.get()
		initState(api)
		cleanup(installAppIconPatches())
		registerSettingsRoutes(cleanup, api)
	},
	SettingsComponent: SettingsPage,
})
