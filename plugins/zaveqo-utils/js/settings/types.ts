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
	shrinkYouBarAvatar: boolean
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
	mp4ToGifEnabled: boolean
	mp4ToGifConfig: Mp4ToGifConfig
}

export interface Mp4ToGifConfig {
	preset: 'compact' | 'balanced' | 'smooth' | 'high-quality'
	advanced: boolean
	fps: number
	maxSide: number
	maxDurationSeconds: number
	maxFileSizeMb: number
}

export const DefaultSettings: Settings = {
	youBarSettingsShortcut: false,
	shrinkYouBarAvatar: false,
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
	mp4ToGifEnabled: false,
	mp4ToGifConfig: {
		preset: 'balanced',
		advanced: false,
		fps: 12,
		maxSide: 360,
		maxDurationSeconds: 8,
		maxFileSizeMb: 8,
	},
}

export function normalizeSettings(
	settings: Partial<Settings> | undefined,
): Settings {
	return {
		...DefaultSettings,
		...settings,
		mp4ToGifConfig: {
			...DefaultSettings.mp4ToGifConfig,
			...settings?.mp4ToGifConfig,
		},
	}
}
