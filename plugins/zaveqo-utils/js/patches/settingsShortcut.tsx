import { getAssetIdByName } from '@valenced/assets'
import { Constants } from '@valenced/discord/common/constants'
import { Dispatcher } from '@valenced/discord/common/flux'
import { Design } from '@valenced/discord/design'
import { RootNavigationRef } from '@valenced/discord/modules/main_tabs_v2'

type SettingsShortcutButtonProps = {
	hasNameplate?: boolean
	onPress: () => void
}

function openDiscordSettings() {
	const sections = Constants?.UserSettingsSections
	if (!sections || typeof sections !== 'object')
		throw new Error('Discord user settings sections are unavailable')

	const section = sections.OVERVIEW
	if (typeof section !== 'string')
		throw new Error('Discord settings overview section is unavailable')

	const navigation = RootNavigationRef.getRootNavigationRef()
	if (!navigation.isReady()) throw new Error('Discord navigation is not ready')

	Dispatcher.dispatch({ type: 'USER_SETTINGS_MODAL_INIT', section })
	navigation.navigate('settings', { screen: section })
}

function SettingsShortcutButton({
	hasNameplate,
	onPress,
}: SettingsShortcutButtonProps) {
	const { IconButton } = Design
	const settingsIcon = getAssetIdByName('SettingsIcon')!

	return (
		<IconButton
			size="sm"
			variant={hasNameplate ? 'secondary-overlay' : 'tertiary'}
			icon={settingsIcon}
			accessibilityLabel="Open Discord settings"
			onPress={onPress}
		/>
	)
}

export { openDiscordSettings, SettingsShortcutButton }
