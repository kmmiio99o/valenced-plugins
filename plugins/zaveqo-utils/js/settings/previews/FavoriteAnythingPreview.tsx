import { getAssetIdByName } from '@valenced/assets'
import { Tokens } from '@valenced/discord/common/tokens'
import { Design } from '@valenced/discord/design'
import { useState } from 'react'
import { Image, View } from 'react-native'
import {
	DiscordTokenProvider,
	useDiscordToken,
} from '../../utils/discordTokens'

function FavoriteAnythingPreviewContent({ enabled }: { enabled: boolean }) {
	const { Card, IconButton } = Design
	const background = useDiscordToken(Tokens.default.colors.BACKGROUND_PRIMARY)
	const [imageKey] = useState(() => Math.random().toString(36).slice(2))

	return (
		<Card
			variant="secondary"
			shadow="low"
			style={{
				width: '100%',
				aspectRatio: 4 / 3,
				backgroundColor: background,
				padding: 0,
				borderRadius: Tokens.default.radii.lg,
				overflow: 'hidden',
			}}
		>
			<View
				pointerEvents="none"
				style={{
					flex: 1,
					backgroundColor: background,
					padding: Tokens.default.space.PX_8,
				}}
			>
				<Image
					source={{
						uri: `https://cataas.com/cat?width=640&height=480&random=${imageKey}`,
					}}
					resizeMode="cover"
					accessibilityLabel="Random cat in the media viewer preview"
					style={{
						position: 'absolute',
						top: 0,
						right: 0,
						bottom: 0,
						left: 0,
					}}
				/>
				<View
					style={{
						flexDirection: 'row',
						alignItems: 'center',
						gap: Tokens.default.space.PX_8,
					}}
				>
					<IconButton
						size="md"
						variant="secondary-overlay"
						icon={getAssetIdByName('XSmallIcon')!}
						accessibilityLabel="Close preview"
						onPress={() => {}}
					/>
					<View style={{ flex: 1 }} />
					<View style={{ opacity: enabled ? 1 : 0.45 }}>
						<IconButton
							size="md"
							variant="secondary-overlay"
							icon={getAssetIdByName('StarOutlineIcon')!}
							accessibilityLabel="Add to favorites preview"
							onPress={() => {}}
						/>
					</View>
					<IconButton
						size="md"
						variant="secondary-overlay"
						icon={getAssetIdByName('MoreVerticalIcon')!}
						accessibilityLabel="More options preview"
						onPress={() => {}}
					/>
				</View>
			</View>
		</Card>
	)
}

export default function FavoriteAnythingPreview({
	enabled,
}: {
	enabled: boolean
}) {
	return (
		<DiscordTokenProvider>
			<FavoriteAnythingPreviewContent enabled={enabled} />
		</DiscordTokenProvider>
	)
}
