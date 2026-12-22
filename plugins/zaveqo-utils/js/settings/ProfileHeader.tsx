import { Tokens } from '@valenced/discord/common/tokens'
import { Design } from '@valenced/discord/design'
import { getStore } from '@valenced/discord/flux'
import { useEffect, useRef, useState } from 'react'
import { Animated, Pressable, View } from 'react-native'
import { closeToast, showToast, updateToast } from '../patches/spotify/discord'
import { DiscordTokenProvider, useDiscordToken } from '../utils/discordTokens'

export const PROFILE_USER_ID = '879393496627306587'

export type ProfileUser = {
	username?: string
	globalName?: string | null
	getAvatarURL?(guildId?: string | null, size?: number): string | undefined
}

type UserStore = {
	getUser?(userId: string): ProfileUser | undefined
	addChangeListener(listener: () => void): void
	removeChangeListener(listener: () => void): void
}

export function useProfileUser() {
	const [user, setUser] = useState<ProfileUser>()

	useEffect(() => {
		let unsubscribe: (() => void) | undefined
		const cancelLookup = getStore<UserStore>('UserStore', store => {
			const update = () => setUser(store.getUser?.(PROFILE_USER_ID))
			update()
			store.addChangeListener(update)
			unsubscribe = () => store.removeChangeListener(update)
		})

		return () => {
			cancelLookup()
			unsubscribe?.()
		}
	}, [])

	return user
}

function ProfileAvatarFallback({
	size,
	borderRadius,
}: {
	size: number
	borderRadius: number
}) {
	const accentColour = useDiscordToken(
		Tokens.default.colors.BACKGROUND_MODIFIER_ACCENT,
	)
	return (
		<View
			style={{
				width: size,
				height: size,
				borderRadius,
				backgroundColor: accentColour,
			}}
		/>
	)
}

export function ProfileAvatar({
	size,
	user,
	interactive = false,
	borderRadius = size / 2,
}: {
	size: number
	user?: ProfileUser
	interactive?: boolean
	borderRadius?: number
}) {
	const spin = useRef(new Animated.Value(0)).current
	const scale = useRef(new Animated.Value(1)).current
	const combo = useRef(0)
	const comboTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
	const comboToastId = useRef<string | null>(null)
	const avatarUrl = user?.getAvatarURL?.(null, 128)

	const handlePressIn = () => {
		spin.setValue(0)
		Animated.spring(spin, {
			toValue: 1,
			mass: 3,
			stiffness: 250,
			useNativeDriver: true,
		}).start()

		if (comboTimer.current) clearTimeout(comboTimer.current)
		comboTimer.current = setTimeout(() => {
			combo.current = 0
			if (comboToastId.current) {
				closeToast(comboToastId.current)
				comboToastId.current = null
			}
		}, 1_000)
		combo.current += 1

		if (combo.current >= 5) {
			const content = `COMBO: ${combo.current.toString().padStart(3, '0')}`
			const updated = comboToastId.current
				? updateToast(comboToastId.current, { content })
				: false
			if (!updated) {
				comboToastId.current = showToast({
					content,
					duration: 0,
					key: 'ZAVEQO_UTILS_AVATAR_COMBO',
				})
			}
			scale.setValue(1 + combo.current / 50)
			Animated.timing(scale, {
				toValue: 1,
				duration: 500,
				useNativeDriver: true,
			}).start()
		}
	}

	useEffect(
		() => () => {
			if (comboTimer.current) clearTimeout(comboTimer.current)
			if (comboToastId.current) closeToast(comboToastId.current)
		},
		[],
	)

	const image = avatarUrl ? (
		<Animated.Image
			source={{ uri: avatarUrl }}
			resizeMode="cover"
			style={{
				width: size,
				height: size,
				borderRadius,
				transform: [
					{
						rotate: spin.interpolate({
							inputRange: [0, 1],
							outputRange: ['0deg', '540deg'],
						}),
					},
					{ scale },
				],
			}}
		/>
	) : (
		<DiscordTokenProvider>
			<ProfileAvatarFallback size={size} borderRadius={borderRadius} />
		</DiscordTokenProvider>
	)

	return interactive ? (
		<Pressable
			onPressIn={handlePressIn}
			accessibilityRole="button"
			accessibilityLabel="ZaveqoUtils profile avatar"
		>
			{image}
		</Pressable>
	) : (
		image
	)
}

export default function ProfileHeader() {
	const { Text } = Design
	const user = useProfileUser()

	return (
		<View
			style={{
				alignItems: 'center',
				marginVertical: Tokens.default.space.PX_24,
				gap: Tokens.default.space.PX_8,
			}}
		>
			<ProfileAvatar
				size={85}
				user={user}
				interactive
				borderRadius={Tokens.default.radii.md}
			/>
			<Text variant="display-md" color="text-default">
				ZaveqoUtils
			</Text>
		</View>
	)
}
