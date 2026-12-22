import { currentTrack, mySpotifyActivity } from './activity'
import { errorText, findByProps, store, toast } from './discord'
import type { MessageSender } from './types'

interface SelectedChannelStore {
	getChannelId(): string | undefined
}

interface DraftStore {
	getDraft(channelId: string, type: number): string | undefined
}

async function sendMessage(
	message: object,
	clearDraft: boolean,
	options: object = {},
	targetChannelId?: string,
): Promise<void> {
	const sender = findByProps<MessageSender>('sendMessage', 'revealMessage')
	const channelId =
		targetChannelId ??
		store<SelectedChannelStore>('SelectedChannelStore')?.getChannelId()
	if (!sender || !channelId) {
		toast('Open a chat first, then try again.')
		return undefined
	}

	try {
		await sender.sendMessage(
			channelId,
			{
				tts: false,
				invalidEmojis: [],
				validNonShortcutEmojis: [],
				...message,
			},
			clearDraft,
			options,
		)
	} catch (error) {
		toast(`Could not send Spotify message: ${errorText(error)}`)
	}
}

export async function sendInvite(): Promise<void> {
	const activity = mySpotifyActivity()
	if (!activity?.party?.id) {
		toast('Play something on Spotify first.')
		return
	}

	const channelId = store<SelectedChannelStore>(
		'SelectedChannelStore',
	)?.getChannelId()
	if (!channelId) {
		toast('Open a chat first, then try again.')
		return
	}
	const draft = store<DraftStore>('DraftStore')?.getDraft(channelId, 0) ?? ''
	await sendMessage(
		{ content: draft },
		true,
		{ activityAction: { activity, type: 3 } },
		channelId,
	)
}

function trackUrl(trackId: string): string {
	return `https://open.spotify.com/track/${encodeURIComponent(
		trackId.replace(/^spotify:track:/, ''),
	)}`
}

export async function sendSongLink(): Promise<void> {
	const track = currentTrack()
	if (!track.trackId) {
		toast('Play something on Spotify first.')
		return
	}
	await sendMessage({ content: trackUrl(track.trackId) }, false)
}

export async function sendAlbumLink(): Promise<void> {
	const track = currentTrack()
	if (!track.trackId) {
		toast('Play something on Spotify first.')
		return
	}
	if (!track.albumId) {
		toast('Could not find the album for this song.')
		return
	}
	const albumId = track.albumId.replace(/^spotify:album:/, '')
	await sendMessage(
		{
			content: `https://open.spotify.com/album/${encodeURIComponent(albumId)}`,
		},
		false,
	)
}
