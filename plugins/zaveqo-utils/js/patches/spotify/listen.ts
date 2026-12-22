import { onFluxEventDispatched } from '@valenced/discord/flux'
import { lookupModule } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { songKey, spotifyActivityOf } from './activity'
import {
	FOLLOW_GONE_MS,
	FOLLOW_INTERVAL_MS,
	FOLLOW_NUDGE_MS,
	PLAYER_STATE_TIMEOUT_MS,
} from './constants'
import { errorText, store, toast } from './discord'
import { playThroughSpotify } from './web'
import type {
	Follow,
	SpotifyActions,
	SpotifyActivity,
	SpotifyStore,
} from './types'

let spotifyActions: SpotifyActions | undefined
let follow: Follow | undefined
let followTimer: ReturnType<typeof setInterval> | undefined
let followNudge: ReturnType<typeof setTimeout> | undefined

function isSpotifyActions(value: unknown): value is SpotifyActions {
	if (!value || typeof value !== 'object') return false
	const actions = value as Partial<SpotifyActions>
	return (
		typeof actions.play === 'function' && typeof actions.sync === 'function'
	)
}

export function noteSpotifyActions(value: unknown): void {
	if (!spotifyActions && isSpotifyActions(value)) spotifyActions = value
}

function findSpotifyActions(): SpotifyActions | undefined {
	if (isSpotifyActions(spotifyActions)) return spotifyActions
	const found = lookupModule(withProps('play', 'sync'))[0]
	if (isSpotifyActions(found)) spotifyActions = found
	return spotifyActions
}

function waitForPlayerState(): {
	promise: Promise<void>
	cancel: () => void
} {
	let complete = false
	let unsubscribe: (() => unknown) | undefined
	let resolvePromise: () => void = () => {}
	const promise = new Promise<void>(resolve => {
		resolvePromise = resolve
	})
	const finish = () => {
		if (complete) return
		complete = true
		unsubscribe?.()
		clearTimeout(timer)
		resolvePromise()
	}
	const timer = setTimeout(finish, PLAYER_STATE_TIMEOUT_MS)
	unsubscribe = onFluxEventDispatched('SPOTIFY_PLAYER_STATE', payload => {
		finish()
		return payload
	})
	return {
		promise,
		cancel: () => {
			complete = true
			unsubscribe?.()
			clearTimeout(timer)
		},
	}
}

function stopFollowing(): void {
	follow = undefined
	if (followTimer) clearInterval(followTimer)
	if (followNudge) clearTimeout(followNudge)
	followTimer = undefined
	followNudge = undefined
}

function checkFollowed(): void {
	const current = follow
	if (!current) return

	const latest = spotifyActivityOf(current.userId)
	if (!latest) {
		current.key = ''
		if (!current.goneAt) current.goneAt = Date.now()
		else if (Date.now() - current.goneAt > FOLLOW_GONE_MS) stopFollowing()
		return
	}

	current.goneAt = 0
	const key = songKey(latest)
	if (key === current.key) return
	current.key = key

	const actions = findSpotifyActions()
	if (!actions) {
		void playThroughSpotify(latest)
		return
	}

	const wait = waitForPlayerState()
	void Promise.resolve()
		.then(() => actions.play(latest, current.userId))
		.then(() => wait.promise)
		.then(() => actions.sync(latest, current.userId))
		.catch(error => {
			wait.cancel()
			toast(`Discord could not start Spotify: ${errorText(error)}`)
		})
}

function startFollowing(activity: SpotifyActivity, userId: string): void {
	stopFollowing()
	follow = { userId, key: songKey(activity) }
	followTimer = setInterval(checkFollowed, FOLLOW_INTERVAL_MS)
}

export function onPresenceUpdates<T>(payload: T): T {
	if (follow) {
		if (followNudge) clearTimeout(followNudge)
		followNudge = setTimeout(() => {
			followNudge = undefined
			checkFollowed()
		}, FOLLOW_NUDGE_MS)
	}
	return payload
}

export function resetSpotifyListening(): void {
	spotifyActions = undefined
	stopFollowing()
}

function listenWithDiscord(
	actions: SpotifyActions,
	activity: SpotifyActivity,
	userId: string,
): Promise<boolean> {
	const sync = () =>
		Promise.resolve()
			.then(() => actions.sync(activity, userId))
			.then(
				() => true,
				error => {
					toast(`Spotify could not sync: ${errorText(error)}`)
					return false
				},
			)

	if (store<SpotifyStore>('SpotifyStore')?.getActivity?.()) return sync()

	return new Promise(resolve => {
		const wait = waitForPlayerState()
		void Promise.resolve()
			.then(() => actions.play(activity, userId))
			.then(() => wait.promise)
			.then(sync)
			.then(resolve)
			.catch(error => {
				wait.cancel()
				toast(`Discord could not start Spotify: ${errorText(error)}`)
				resolve(false)
			})
	})
}

export function listen(
	reason: string | false,
	activity: SpotifyActivity,
	userId: string | undefined,
): false | Promise<boolean> {
	if (reason) {
		toast(reason)
		return false
	}
	if (!userId) {
		toast('Could not find that Spotify listener.')
		return false
	}

	const actions = findSpotifyActions()
	const started = actions
		? listenWithDiscord(actions, activity, userId)
		: playThroughSpotify(activity)
	return Promise.resolve(started).then(success => {
		if (!success) return false
		startFollowing(activity, userId)
		return true
	})
}
