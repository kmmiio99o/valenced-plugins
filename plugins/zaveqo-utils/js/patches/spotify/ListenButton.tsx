import { getAssetIdByName } from '@valenced/assets'
import { Tokens } from '@valenced/discord/common/tokens'
import { Design } from '@valenced/discord/design'
import { onFluxEventDispatched } from '@valenced/discord/flux'
import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { mySpotifyActivity, userIdOf } from './activity'
import { store, toast } from './discord'
import { listen } from './listen'
import type { ReactNode } from 'react'
import type { SpotifyActivity, UserStore } from './types'

interface ButtonProps {
	button: ReactNode
	activity: SpotifyActivity
}

function disabledReason(
	activity: SpotifyActivity,
	userId: string,
): string | undefined {
	const self = store<UserStore>('UserStore')?.getCurrentUser?.()
	if (self?.id === userId)
		return 'Listen along with someone else, not yourself.'
	if (mySpotifyActivity()?.party?.id === activity.party?.id)
		return "You're already listening along."
	return undefined
}

export default function ListenButton({ button, activity }: ButtonProps) {
	const [, setTick] = useState(0)
	const [loading, setLoading] = useState(false)
	const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
	const userId = userIdOf(activity)
	const reason = userId
		? disabledReason(activity, userId)
		: 'No listener found.'

	useEffect(() => {
		const unsubscribe = onFluxEventDispatched(
			'SPOTIFY_PLAYER_STATE',
			payload => {
				setTimeout(() => setTick(value => value + 1), 0)
				return payload
			},
		)
		return () => {
			unsubscribe()
			if (timer.current) clearTimeout(timer.current)
		}
	}, [])

	const press = () => {
		if (loading) return
		if (reason) {
			toast(reason)
			return
		}
		const result = listen(false, activity, userId)
		if (!result) return

		setLoading(true)
		if (timer.current) clearTimeout(timer.current)
		const done = () => {
			timer.current = setTimeout(() => setLoading(false), 1200)
		}
		void result.then(done, done)
	}

	const control = (
		<View
			style={{
				alignSelf: 'stretch',
				aspectRatio: 1,
				borderRadius: Tokens.default.radii.round,
				overflow: 'hidden',
				opacity: reason ? 0.5 : 1,
			}}
		>
			<Design.IconButton
				size="md"
				variant="secondary"
				icon={getAssetIdByName('ic_spotify_white_16px')!}
				accessibilityLabel="Listen along"
				loading={loading}
				onPress={press}
				style={{ alignSelf: 'stretch' }}
			/>
		</View>
	)

	return (
		<View
			style={{
				flexDirection: 'row',
				flex: 1,
				alignItems: 'stretch',
				gap: Tokens.default.space.PX_4,
			}}
		>
			{control}
			<View style={{ flex: 1, minWidth: 0 }}>{button}</View>
		</View>
	)
}

export function activityFromProps(props: unknown): SpotifyActivity | undefined {
	if (!props || typeof props !== 'object') return undefined
	const value = props as {
		activity?: SpotifyActivity
		party?: SpotifyActivity['party'] | SpotifyActivity
		type?: number
		name?: string
	}
	const activity = value.activity
	if (userIdOf(activity)) return activity
	if (userIdOf(value.party as SpotifyActivity | undefined))
		return value.party as SpotifyActivity
	if (
		value.type === 2 &&
		(value.name === 'Spotify' || userIdOf(value as SpotifyActivity))
	)
		return value as SpotifyActivity
	return undefined
}
