import { store } from './discord'
import type {
	CurrentTrack,
	PresenceStore,
	SpotifyActivity,
	SpotifyStore,
	UserStore,
} from './types'

function isSpotifyActivity(
	activity: SpotifyActivity | undefined,
): activity is SpotifyActivity {
	return (
		!!activity &&
		activity.type === 2 &&
		(activity.name === 'Spotify' ||
			activity.id?.startsWith('spotify') === true ||
			activity.party?.id?.startsWith('spotify:') === true)
	)
}

export function mySpotifyActivity(): SpotifyActivity | undefined {
	const own = store<SpotifyStore>('SpotifyStore')?.getActivity?.()
	if (own?.party?.id) return own

	const self = store<UserStore>('UserStore')?.getCurrentUser?.()
	const activities =
		(self && store<PresenceStore>('PresenceStore')?.getActivities?.(self.id)) ||
		[]
	return activities.find(isSpotifyActivity) ?? own
}

export function spotifyActivityOf(userId: string): SpotifyActivity | undefined {
	return store<PresenceStore>('PresenceStore')
		?.getActivities?.(userId)
		?.find(activity => isSpotifyActivity(activity) && !!activity.party?.id)
}

export function userIdOf(
	activity: { party?: { id?: string } } | undefined,
): string | undefined {
	const match = /^spotify:([^:]+)$/.exec(activity?.party?.id ?? '')
	return match?.[1]
}

export function currentTrack(): CurrentTrack {
	const track = store<SpotifyStore>('SpotifyStore')?.getTrack?.()
	const activity = mySpotifyActivity()
	const meta = activity?.metadata
	let albumId = track?.album?.id || meta?.album_id
	if (!albumId && typeof meta?.context_uri === 'string') {
		albumId = /^spotify:album:([\w]+)/.exec(meta.context_uri)?.[1]
	}
	return { trackId: track?.id || activity?.sync_id, albumId }
}

export function songKey(activity: SpotifyActivity): string {
	return [
		activity.sync_id,
		activity.timestamps?.start ?? '',
		activity.details ?? '',
		activity.metadata?.album_id ?? '',
	].join('|')
}
