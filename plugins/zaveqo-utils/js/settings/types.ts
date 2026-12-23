import type { HiddenApi } from '@valenced/hidden'

export const READ_ALL_NOTIFICATIONS_PLUGIN_ID =
	'dev.nexza.read-all-notifications'

export function getReadAllNotificationsPluginStatus(
	hidden: HiddenApi | undefined,
): boolean | undefined {
	if (!hidden) return undefined
	return hidden.plugins.internal.pList.has(READ_ALL_NOTIFICATIONS_PLUGIN_ID)
}

export interface Settings {
	youBarSettingsShortcut: boolean
	moveDmsToYouBar: boolean
	moveFavoritesToYouBar: boolean
	moveReadAllToYouBar: boolean
	hideUserProfileNote: boolean
	spotifyListenAlong: boolean
	spotifySendInvite: boolean
	spotifySendSongLink: boolean
	spotifySendAlbumLink: boolean
	commandPopoutCopyMention: boolean
	commandPopoutCopyId: boolean
	editUploadFilename: boolean
	favoriteAnything: boolean
}

export const DefaultSettings: Settings = {
	youBarSettingsShortcut: false,
	moveDmsToYouBar: false,
	moveFavoritesToYouBar: false,
	moveReadAllToYouBar: false,
	hideUserProfileNote: false,
	spotifyListenAlong: false,
	spotifySendInvite: false,
	spotifySendSongLink: false,
	spotifySendAlbumLink: false,
	commandPopoutCopyMention: false,
	commandPopoutCopyId: false,
	editUploadFilename: false,
	favoriteAnything: false,
}
