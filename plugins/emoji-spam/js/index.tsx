import { installMessageActions } from './patches/messageActions'
import { installReactionInitialization } from './reactions'
import { DEFAULT_SETTINGS } from './types'
import { installEmojiPickerInitialization } from './ui/emojiPicker'
import Settings from './ui/SettingsPage'
import type { PluginOptions } from './types'

export default plugin<PluginOptions>({
	jsonStorage: {
		load: true,
		default: DEFAULT_SETTINGS,
	},

	async start({ cleanup, jsonStorage, plugin }) {
		try {
			installEmojiPickerInitialization(cleanup)
			installReactionInitialization(cleanup)
			await installMessageActions(cleanup, jsonStorage, error =>
				plugin.reportError(error),
			)
		} catch (error) {
			plugin.reportError(error)
		}
	},

	SettingsComponent: Settings,
})
