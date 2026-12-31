import { Tokens } from '@valenced/discord/common/tokens'
import { Design } from '@valenced/discord/design'
import { getStore } from '@valenced/discord/flux'
import { lookupModule } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { useEffect, useState } from 'react'
import { Image, View } from 'react-native'

const AUTHOR_ID = '879393496627306587'
const AVATAR_SIZE = 48
const DECORATION_TO_AVATAR_RATIO = 1.2
const { Text } = Design

interface AvatarDecoration {
	asset?: string
	skuId?: string
	expiresAt?: number
}

interface Author {
	username?: string
	globalName?: string | null
	avatarDecoration?: AvatarDecoration | null
	getAvatarURL?(guildId?: string | null, size?: number): string | undefined
}

interface ImageResolver {
	getAvatarDecorationURL(options: {
		avatarDecoration: AvatarDecoration
		size?: number
		canAnimate?: boolean
	}): string | null
	default: unknown
}

interface UserStore {
	getUser(userId: string): Author | undefined
	addChangeListener(listener: () => void): void
	removeChangeListener(listener: () => void): void
}

function useAuthor(): Author | undefined {
	const [author, setAuthor] = useState<Author>()

	useEffect(() => {
		let active = true
		let unsubscribe: (() => void) | undefined
		const cancelLookup = getStore<UserStore>('UserStore', store => {
			if (!active) return
			const update = () => {
				if (active) setAuthor(store.getUser(AUTHOR_ID))
			}
			update()
			store.addChangeListener(update)
			unsubscribe = () => store.removeChangeListener(update)
		})

		return () => {
			active = false
			cancelLookup()
			unsubscribe?.()
		}
	}, [])

	return author
}

export function AuthorMessage() {
	const author = useAuthor()
	const displayName = author?.globalName ?? author?.username ?? 'Zaveqo'
	const avatarUrl = author?.getAvatarURL?.(null, 96)
	const [AvatarUtils] = lookupModule(
		withProps<ImageResolver>('getAvatarDecorationURL', 'default'),
	)
	const decorationSize = AVATAR_SIZE * DECORATION_TO_AVATAR_RATIO
	const decorationUrl = author?.avatarDecoration
		? (AvatarUtils?.getAvatarDecorationURL({
				avatarDecoration: author.avatarDecoration,
				size: decorationSize,
			}) ?? undefined)
		: undefined
	const containerSize = decorationUrl ? decorationSize : AVATAR_SIZE

	return (
		<View
			style={{
				alignItems: 'center',
				flexDirection: 'row',
				gap: Tokens.default.space.PX_12,
			}}
		>
			{avatarUrl ? (
				<View
					style={{
						alignItems: 'center',
						height: containerSize,
						justifyContent: 'center',
						width: containerSize,
					}}
				>
					<Image
						accessible
						accessibilityLabel={`${displayName}'s Discord avatar`}
						source={{ uri: avatarUrl }}
						style={{
							width: AVATAR_SIZE,
							height: AVATAR_SIZE,
							borderRadius: Tokens.default.radii.round,
						}}
					/>
					{decorationUrl ? (
						<Image
							source={{ uri: decorationUrl }}
							style={{
								height: decorationSize,
								position: 'absolute',
								width: decorationSize,
							}}
						/>
					) : null}
				</View>
			) : null}
			<View style={{ gap: Tokens.default.space.PX_4 }}>
				<Text variant="body-md/semibold" color="text-default">
					{displayName}
				</Text>
				<Text variant="body-sm/normal" color="text-muted">
					Plugin author
				</Text>
			</View>
		</View>
	)
}
