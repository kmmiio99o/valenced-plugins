import { patchGuildsBar } from './guildsBar'
import { patchReadAllGuildsBarButton } from './readAllGuildsBar'
import { patchUserProfileNote } from './userProfileNote'
import { patchYouBar } from './youBar'
import type { Settings } from '../settings/types'

export function patchZaveqoUtils(
	settings: Settings,
	reportError: (error: unknown) => void,
	readAllPluginStatus: boolean | undefined,
) {
	const cleanups: (() => void)[] = []
	const activeSettings = {
		...settings,
		moveReadAllToYouBar:
			readAllPluginStatus === true && settings.moveReadAllToYouBar,
	}

	if (
		activeSettings.youBarSettingsShortcut ||
		activeSettings.moveDmsToYouBar ||
		activeSettings.moveFavoritesToYouBar
	)
		cleanups.push(patchYouBar(activeSettings, reportError))
	if (activeSettings.moveDmsToYouBar || activeSettings.moveFavoritesToYouBar)
		cleanups.push(patchGuildsBar(activeSettings, readAllPluginStatus))
	if (activeSettings.moveReadAllToYouBar && activeSettings.moveDmsToYouBar)
		cleanups.push(patchReadAllGuildsBarButton())
	if (activeSettings.hideUserProfileNote) cleanups.push(patchUserProfileNote())

	return () => cleanups.forEach(cleanup => cleanup())
}
