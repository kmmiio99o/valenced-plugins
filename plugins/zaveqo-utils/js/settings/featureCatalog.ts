import type { Settings } from './types'

type BooleanSettingKey = {
	[Key in keyof Settings]: Settings[Key] extends boolean ? Key : never
}[keyof Settings]

export interface Feature {
	id: string
	route: string
	title: string
	description: string
	icon: string
	preview?:
		| 'youbar'
		| 'profile'
		| 'spotify'
		| 'command-popout'
		| 'upload-filename'
		| 'favorite-anything'
		| 'mp4-to-gif'
	settings: {
		key: BooleanSettingKey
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
				key: 'shrinkYouBarAvatar',
				title: 'Shrink avatar pill',
				description:
					'Use the smaller inline avatar instead of the large protruding one.',
				icon: 'UserCircleIcon',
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
	{
		id: 'command-popout',
		route: 'dev.zaveqo.zaveqo-utils.command-popout',
		title: 'Command popout',
		description:
			'Copy the mention or ID of a slash command from its executed-command popout.',
		icon: 'ChatIcon',
		preview: 'command-popout',
		settings: [
			{
				key: 'commandPopoutCopyMention',
				title: 'Copy command mention',
				description: 'Add a button to copy the slash command mention.',
				icon: 'LinkIcon',
			},
			{
				key: 'commandPopoutCopyId',
				title: 'Copy command ID',
				description: 'Add a button to copy the slash command ID.',
				icon: 'IdIcon',
			},
		],
	},
	{
		id: 'upload-filename',
		route: 'dev.zaveqo.zaveqo-utils.upload-filename',
		title: 'Edit file names',
		description: 'Rename files attached to a message before sending.',
		icon: 'PencilIcon',
		preview: 'upload-filename',
		settings: [
			{
				key: 'editUploadFilename',
				title: 'Edit file names before sending',
				description:
					'Show an edit button beside each pending attachment in the composer.',
				icon: 'PencilIcon',
			},
		],
	},
	{
		id: 'favorite-anything',
		route: 'dev.zaveqo.zaveqo-utils.favorite-anything',
		title: 'Favorite anything',
		description:
			'Add favorites for the image and video types Discord can display.',
		icon: 'StarIcon',
		preview: 'favorite-anything',
		settings: [
			{
				key: 'favoriteAnything',
				title: 'Enable Favorite Anything',
				description:
					'Add favorites for the image and video types Discord can display in chat.',
				icon: 'StarIcon',
			},
		],
	},
	{
		id: 'mp4-to-gif',
		route: 'dev.zaveqo.zaveqo-utils.mp4-to-gif',
		title: 'MP4 to GIF',
		description: 'Convert a pending MP4 attachment to a compact GIF.',
		icon: 'ImageIcon',
		preview: 'mp4-to-gif',
		settings: [
			{
				key: 'mp4ToGifEnabled',
				title: 'Enable MP4 to GIF',
				description: 'Add a conversion button to pending MP4 attachments.',
				icon: 'ImageIcon',
			},
		],
	},
]
