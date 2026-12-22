export const SPOTIFY_API = 'https://api.spotify.com/v1'
export const PLAYER_STATE_TIMEOUT_MS = 1200
export const FOLLOW_INTERVAL_MS = 1000
export const FOLLOW_NUDGE_MS = 50
export const FOLLOW_GONE_MS = 60_000
export const PRESS_DEBOUNCE_MS = 1500

export const PLAY_ERRORS: Record<number, string> = {
	401: 'Spotify sign-in expired. Open Spotify and try again.',
	403: 'Spotify Premium is needed to listen along.',
	404: 'No Spotify device found. Open Spotify on this phone first.',
	429: 'Spotify is busy. Try again in a moment.',
}
