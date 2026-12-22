import { PLAY_ERRORS, SPOTIFY_API } from './constants'
import { errorText, rest, store, toast } from './discord'
import type { SpotifyActivity, SpotifyStore } from './types'

async function spotifyAccess(): Promise<{
	token?: string
	deviceId?: string
}> {
	const spotify = store<SpotifyStore>('SpotifyStore')
	const current = spotify?.getActiveSocketAndDevice?.()
	const socket = current?.socket ?? current
	let token = socket?.accessToken
	let accountId = socket?.accountId
	const http = rest()

	if (!token && http?.get) {
		if (!accountId) {
			const response = await http.get({ url: '/users/@me/connections' })
			const connections = Array.isArray(response?.body) ? response.body : []
			const linked = connections.find(
				(connection): connection is { id: string } =>
					!!connection &&
					typeof connection === 'object' &&
					(connection as { type?: string }).type === 'spotify' &&
					!(connection as { revoked?: boolean }).revoked &&
					typeof (connection as { id?: unknown }).id === 'string',
			)
			accountId = linked?.id
		}

		if (accountId) {
			const response = await http.get({
				url: `/users/@me/connections/spotify/${accountId}/access-token`,
			})
			const accessToken = (response?.body as { access_token?: unknown })
				?.access_token
			if (typeof accessToken === 'string') token = accessToken
		}
	}

	return { token, deviceId: current?.device?.id }
}

async function pickDevice(token: string): Promise<string | undefined> {
	const response = await fetch(`${SPOTIFY_API}/me/player/devices`, {
		headers: { Authorization: `Bearer ${token}` },
	})
	if (!response.ok) return undefined

	const body = (await response.json()) as {
		devices?: Array<{
			id: string
			is_active?: boolean
			is_restricted?: boolean
		}>
	}
	const devices = body.devices?.filter(device => !device.is_restricted) ?? []
	return (devices.find(device => device.is_active) ?? devices[0])?.id
}

function albumUri(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined
	const match =
		/^(?:spotify:album:|https?:\/\/(?:open\.)?spotify\.com\/album\/)([\w]+)/.exec(
			value,
		)
	if (match) return `spotify:album:${match[1]}`
	return /^\w{10,}$/.test(value) ? `spotify:album:${value}` : undefined
}

async function albumOf(
	token: string,
	activity: SpotifyActivity,
	trackId: string,
): Promise<string | undefined> {
	const metadata = activity.metadata
	const album = metadata?.album
	const guesses = [
		metadata?.album_uri,
		metadata?.context_uri,
		typeof album === 'object' ? album?.uri : undefined,
		typeof album === 'object' ? album?.id : album,
		metadata?.album_id,
	]
	for (const guess of guesses) {
		const uri = albumUri(guess)
		if (uri) return uri
	}

	const response = await fetch(
		`${SPOTIFY_API}/tracks/${encodeURIComponent(trackId)}`,
		{ headers: { Authorization: `Bearer ${token}` } },
	)
	if (!response.ok) return undefined
	const track = (await response.json()) as {
		album?: { uri?: string; id?: string }
	}
	return albumUri(track.album?.uri) ?? albumUri(track.album?.id)
}

export async function playThroughSpotify(
	activity: SpotifyActivity,
): Promise<boolean> {
	try {
		const access = await spotifyAccess()
		if (!access.token)
			throw new Error(
				'No Spotify sign-in found. Link Spotify in Discord and open the Spotify app.',
			)
		const trackId = activity.sync_id?.replace(/^spotify:track:/, '')
		if (!trackId) throw new Error('This activity has no track to play.')

		const album = await albumOf(access.token, activity, trackId)
		if (!album) throw new Error('Could not find the album of that track.')
		const deviceId = (await pickDevice(access.token)) ?? access.deviceId
		const start = Number(activity.timestamps?.start)
		const position = start ? Math.max(0, Date.now() - start) : 0
		const url = `${SPOTIFY_API}/me/player/play${
			deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : ''
		}`
		const response = await fetch(url, {
			method: 'PUT',
			headers: {
				Authorization: `Bearer ${access.token}`,
				'Content-Type': 'application/json',
			},
			body: JSON.stringify({
				context_uri: album,
				offset: { uri: `spotify:track:${trackId}` },
				position_ms: position,
			}),
		})
		if (!response.ok)
			throw new Error(
				PLAY_ERRORS[response.status] ?? `Spotify said no (${response.status}).`,
			)
		return true
	} catch (error) {
		toast(errorText(error))
		return false
	}
}
