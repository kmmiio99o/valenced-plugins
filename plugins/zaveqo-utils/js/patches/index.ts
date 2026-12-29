import { patchCommandPopout } from './commandPopout'
import { patchFavoriteAnything } from './favoriteAnything'
import { patchGuildsBar } from './guildsBar'
import { patchMp4ToGif } from './mp4ToGif'
import { patchReadAllGuildsBarButton } from './readAllGuildsBar'
import { patchSpotifyTools } from './spotify'
import { patchUploadFilename } from './uploadFilename'
import { patchUserProfileNote } from './userProfileNote'
import { patchQuestDockDefaultOffset, patchYouBar } from './youBar'
import type { Settings } from '../settings/types'

export function patchZaveqoUtils(
	settings: Settings,
	reportError: (error: unknown) => void,
	readAllPluginStatus: boolean | undefined,
	mp4ToGifAvailable: boolean,
) {
	const cleanups: (() => void)[] = []
	const activeSettings = {
		...settings,
		moveReadAllToYouBar:
			readAllPluginStatus === true && settings.moveReadAllToYouBar,
	}

	// Condensed YouBar backgrounds read the quest dock context default outside
	// its provider, where the fake shared value throws.
	cleanups.push(patchQuestDockDefaultOffset(reportError))

	if (settings.commandPopoutCopyMention || settings.commandPopoutCopyId)
		cleanups.push(
			patchCommandPopout(
				{
					copyMention: settings.commandPopoutCopyMention,
					copyId: settings.commandPopoutCopyId,
				},
				reportError,
			),
		)

	if (settings.editUploadFilename)
		cleanups.push(patchUploadFilename(reportError))
	if (settings.favoriteAnything)
		cleanups.push(patchFavoriteAnything(reportError))
	if (settings.mp4ToGifEnabled && mp4ToGifAvailable)
		cleanups.push(patchMp4ToGif(settings.mp4ToGifConfig))

	if (
		activeSettings.youBarSettingsShortcut ||
		activeSettings.moveDmsToYouBar ||
		activeSettings.moveFavoritesToYouBar ||
		activeSettings.shrinkYouBarAvatar
	)
		cleanups.push(patchYouBar(activeSettings, reportError))
	if (activeSettings.moveDmsToYouBar || activeSettings.moveFavoritesToYouBar)
		cleanups.push(patchGuildsBar(activeSettings, readAllPluginStatus))
	if (activeSettings.moveReadAllToYouBar && activeSettings.moveDmsToYouBar)
		cleanups.push(patchReadAllGuildsBarButton())
	if (activeSettings.hideUserProfileNote) cleanups.push(patchUserProfileNote())
	if (
		settings.spotifyListenAlong ||
		settings.spotifySendInvite ||
		settings.spotifySendSongLink ||
		settings.spotifySendAlbumLink
	)
		cleanups.push(patchSpotifyTools(settings))

	return () => cleanups.forEach(cleanup => cleanup())
}
