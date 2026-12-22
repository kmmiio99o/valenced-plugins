import type { Settings } from './types'

export interface Feature {
	id: string
	route: string
	title: string
	description: string
	icon: string
	preview?: 'youbar' | 'profile' | 'spotify'
	settings: {
		key: keyof Settings
		title: string
		description: string
		icon: string
		preview?: 'spotify-listen' | 'spotify-send-menu'
		group?: string
	}[]
}

export const FEATURES: Feature[] = [
	{
		id: 'youbar-options',
		route: 'dev.zaveqo.zaveqo-utils.settings-shortcut',
		title: 'YouBar customization',
		description: 'Customize the shortcuts and buttons shown in your YouBar.',
		icon: 'UserCircleIcon',
		preview: 'youbar',
		settings: [
			{
				key: 'youBarSettingsShortcut',
				title: 'Discord settings shortcut',
				description: 'Add a button to open Discord settings.',
				icon: 'SettingsIcon',
			},
			{
				key: 'moveFavoritesToYouBar',
				title: 'Move Favorites to YouBar',
				description: 'Move Favorites from the GuildsBar to the YouBar.',
				icon: 'StarIcon',
			},
			{
				key: 'moveDmsToYouBar',
				title: 'Move DMs to YouBar',
				description: 'Move Direct Messages from the GuildsBar to the YouBar.',
				icon: 'ChatIcon',
			},
			{
				key: 'moveReadAllToYouBar',
				title: 'Read All in YouBar',
				description: 'Move Read All to the DMs long-press menu.',
				icon: 'ChatCheckIcon',
			},
		],
	},
	{
		id: 'profile-note',
		route: 'dev.zaveqo.zaveqo-utils.profile-note',
		title: 'Hide profile notes',
		description: 'Remove the private-note row from user profile sheets.',
		icon: 'UserIcon',
		preview: 'profile',
		settings: [
			{
				key: 'hideUserProfileNote',
				title: 'Hide profile notes',
				description: 'Remove the private-note row from user profile sheets.',
				icon: 'UserIcon',
			},
		],
	},
	{
		id: 'spotify-tools',
		route: 'dev.zaveqo.zaveqo-utils.spotify-tools',
		title: 'Spotify tools',
		description:
			'Share what you are playing. Listen along requires Spotify linked to Discord, and the Spotify app open on your phone.',
		icon: 'MusicIcon',
		preview: 'spotify',
		settings: [
			{
				key: 'spotifyListenAlong',
				title: 'Listen along button',
				description: 'Add a Listen along button to friends’ Spotify activity.',
				icon: 'MusicIcon',
				preview: 'spotify-listen',
			},
			{
				key: 'spotifySendInvite',
				title: 'Send listen along',
				description: 'Send a listen-along invite from the + menu.',
				icon: 'ChatIcon',
				preview: 'spotify-send-menu',
				group: 'spotify-send-options',
			},
			{
				key: 'spotifySendSongLink',
				title: 'Send song link',
				description: 'Add a + menu shortcut for the current song link.',
				icon: 'LinkIcon',
				group: 'spotify-send-options',
			},
			{
				key: 'spotifySendAlbumLink',
				title: 'Send playing album',
				description: 'Add a + menu shortcut for the current album link.',
				icon: 'ImageIcon',
				group: 'spotify-send-options',
			},
		],
	},
]
