import { getAssetIdByName } from '@valenced/assets'
import { Tokens } from '@valenced/discord/common/tokens'
import { Design } from '@valenced/discord/design'
import { lookupGeneratedIconComponent } from '@valenced/utils/discord'
import { View } from 'react-native'
import {
	DiscordTokenProvider,
	useDiscordToken,
} from '../../utils/discordTokens'
import type { ReactNode } from 'react'
import type { Feature } from '../featureCatalog'
import type { Settings } from '../types'

const SPOTIFY_ICON = getAssetIdByName('ic_spotify_white_16px')!

function PreviewCard({ children }: { children: ReactNode }) {
	return (
		<Design.Card
			variant="secondary"
			shadow="low"
			style={{
				padding: Tokens.default.space.PX_12,
				gap: Tokens.default.space.PX_12,
			}}
		>
			{children}
		</Design.Card>
	)
}

function MenuItem({
	label,
	iconName = 'SpotifyNeutralIcon',
	first = false,
	last = false,
	enabled = true,
}: {
	label: string
	iconName?: string
	first?: boolean
	last?: boolean
	enabled?: boolean
}) {
	const { Text } = Design
	const IconComponent = lookupGeneratedIconComponent(iconName)
	if (!IconComponent) throw new Error(`Discord icon ${iconName} is unavailable`)
	const iconColor = useDiscordToken(Tokens.default.colors.TEXT_STRONG)
	const borderColor = useDiscordToken(Tokens.default.colors.BORDER_SUBTLE)

	return (
		<View
			style={{
				minHeight: 42,
				paddingHorizontal: Tokens.default.space.PX_12,
				flexDirection: 'row',
				alignItems: 'center',
				gap: Tokens.default.space.PX_8,
				borderBottomWidth: last ? 0 : 1,
				borderBottomColor: borderColor,
				borderTopLeftRadius: first ? Tokens.default.radii.lg : 0,
				borderTopRightRadius: first ? Tokens.default.radii.lg : 0,
				borderBottomLeftRadius: last ? Tokens.default.radii.lg : 0,
				borderBottomRightRadius: last ? Tokens.default.radii.lg : 0,
				opacity: enabled ? 1 : 0.5,
			}}
		>
			<IconComponent size="sm" color={iconColor} />
			<Text variant="body-md/normal">{label}</Text>
		</View>
	)
}

function SpotifyActivityPreview({ enabled }: { enabled: boolean }) {
	const { Button, IconButton, Text } = Design
	const SpotifyIcon = lookupGeneratedIconComponent('SpotifyNeutralIcon')
	if (!SpotifyIcon)
		throw new Error('Discord icon SpotifyNeutralIcon is unavailable')

	const iconColor = useDiscordToken(Tokens.default.colors.TEXT_SUBTLE)
	const artworkColor = useDiscordToken(
		Tokens.default.colors.BACKGROUND_SURFACE_HIGHEST,
	)
	const progressTrackColor = useDiscordToken(
		Tokens.default.colors.BACKGROUND_MOD_MUTED,
	)
	const progressColor = useDiscordToken(
		Tokens.default.colors.ACTIVITY_TIMEBAR_PROGRESS_BACKGROUND,
	)

	return (
		<PreviewCard>
			<View
				style={{
					flexDirection: 'row',
					alignItems: 'center',
					gap: Tokens.default.space.PX_4,
				}}
			>
				<Text variant="body-sm/semibold">Listening to Spotify</Text>
				<SpotifyIcon size="sm" color={iconColor} />
			</View>
			<View
				style={{
					flexDirection: 'row',
					alignItems: 'center',
					gap: Tokens.default.space.PX_16,
				}}
			>
				<View
					style={{
						width: 60,
						height: 60,
						alignItems: 'center',
						justifyContent: 'center',
						borderRadius: Tokens.default.radii.xs,
						backgroundColor: artworkColor,
					}}
				>
					<SpotifyIcon size="lg" color={iconColor} />
				</View>
				<View style={{ flex: 1, minWidth: 0, gap: Tokens.default.space.PX_4 }}>
					<Text variant="body-md/semibold" numberOfLines={1}>
						Midnight City
					</Text>
					<Text variant="body-sm/medium" color="text-muted" numberOfLines={1}>
						M83
					</Text>
				</View>
			</View>
			<View>
				<View
					style={{
						height: Tokens.default.space.PX_4,
						marginBottom: Tokens.default.space.PX_4,
						borderRadius: Tokens.default.radii.xs,
						backgroundColor: progressTrackColor,
					}}
				>
					<View
						style={{
							width: '57%',
							height: '100%',
							minWidth: Tokens.default.space.PX_4,
							borderRadius: Tokens.default.radii.xs,
							backgroundColor: progressColor,
						}}
					/>
				</View>
				<View
					style={{
						flexDirection: 'row',
						justifyContent: 'space-between',
					}}
				>
					<Text variant="body-xs/normal" color="text-muted" tabularNumbers>
						2:19
					</Text>
					<Text variant="body-xs/normal" color="text-muted" tabularNumbers>
						4:03
					</Text>
				</View>
			</View>
			<View
				style={{
					flexDirection: 'row',
					alignItems: 'stretch',
					paddingTop: Tokens.default.space.PX_4,
					gap: Tokens.default.space.PX_4,
				}}
			>
				{enabled ? (
					<View
						style={{
							alignSelf: 'stretch',
							aspectRatio: 1,
							borderRadius: Tokens.default.radii.round,
							overflow: 'hidden',
						}}
					>
						<IconButton
							size="md"
							variant="secondary"
							icon={SPOTIFY_ICON}
							accessibilityLabel="Listen along"
							style={{ alignSelf: 'stretch' }}
							onPress={() => {}}
						/>
					</View>
				) : null}
				<View style={{ flex: 1, minWidth: 0 }}>
					<Button
						size="md"
						variant="secondary"
						icon={SPOTIFY_ICON}
						text="Play on Spotify"
						grow
						onPress={() => {}}
					/>
				</View>
			</View>
		</PreviewCard>
	)
}

function SendMenuPreview({ settings }: { settings: Settings }) {
	const { Card } = Design
	const backgroundColor = useDiscordToken(
		Tokens.default.colors.BACKGROUND_SURFACE_HIGHEST,
	)

	return (
		<Card
			variant="secondary"
			shadow="low"
			style={{
				padding: 0,
				backgroundColor,
				borderRadius: Tokens.default.radii.lg,
				overflow: 'hidden',
			}}
		>
			<MenuItem label="Apps" iconName="AppsIcon" first />
			<MenuItem label="Files" iconName="AttachmentIcon" />
			<MenuItem label="Schedule message" iconName="CalendarPlusIcon" />
			<MenuItem
				label="Send listen along"
				enabled={settings.spotifySendInvite}
			/>
			<MenuItem label="Send song link" enabled={settings.spotifySendSongLink} />
			<MenuItem
				label="Send playing album"
				last
				enabled={settings.spotifySendAlbumLink}
			/>
		</Card>
	)
}

export default function SpotifyPreview({
	settings,
	preview,
}: {
	settings: Settings
	preview?: NonNullable<Feature['settings'][number]['preview']>
}) {
	return (
		<DiscordTokenProvider>
			<SpotifyPreviewContent settings={settings} preview={preview} />
		</DiscordTokenProvider>
	)
}

function SpotifyPreviewContent({
	settings,
	preview,
}: {
	settings: Settings
	preview?: NonNullable<Feature['settings'][number]['preview']>
}) {
	switch (preview) {
		case 'spotify-listen':
			return <SpotifyActivityPreview enabled={settings.spotifyListenAlong} />
		case 'spotify-send-menu':
			return <SendMenuPreview settings={settings} />
		default:
			return null
	}
}
