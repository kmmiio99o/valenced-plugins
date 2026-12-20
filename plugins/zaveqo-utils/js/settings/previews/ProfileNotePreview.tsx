import { getAssetIdByName } from '@valenced/assets'
import { Tokens } from '@valenced/discord/common/tokens'
import { Design } from '@valenced/discord/design'
import { getStore } from '@valenced/discord/flux'
import { getModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { lookupGeneratedIconComponent } from '@valenced/utils/discord'
import { useEffect, useState } from 'react'
import { ImageBackground, View } from 'react-native'
import {
	DiscordTokenProvider,
	useDiscordToken,
} from '../../utils/discordTokens'
import {
	PROFILE_USER_ID,
	ProfileAvatar,
	useProfileUser,
} from '../ProfileHeader'

interface UserProfileData {
	banner?: string | null
	bio?: string
	pronouns?: string
}

interface UserProfileStore {
	getUserProfile(userId: string): UserProfileData | undefined
	addChangeListener(listener: () => void): void
	removeChangeListener(listener: () => void): void
}

interface MaybeFetchUserProfileModule {
	default(
		userId: string,
		guildIconURL?: string,
		options?: { type?: string },
	): Promise<boolean>
}

function useOwnProfile() {
	const [profile, setProfile] = useState<UserProfileData>()
	const [fetchFailed, setFetchFailed] = useState(false)

	useEffect(() => {
		let active = true
		let unsubscribe: (() => void) | undefined
		const cancelStoreLookup = getStore<UserProfileStore>(
			'UserProfileStore',
			store => {
				const update = () => setProfile(store.getUserProfile(PROFILE_USER_ID))
				update()
				store.addChangeListener(update)
				unsubscribe = () => store.removeChangeListener(update)
			},
		)
		const cancelProfileFetch =
			getModuleWithImportedPath<MaybeFetchUserProfileModule>(
				'modules/user_profile/maybeFetchUserProfile.tsx',
				module => {
					void module
						.default(PROFILE_USER_ID, undefined, { type: 'action_sheet' })
						.catch(() => {
							if (active) setFetchFailed(true)
						})
				},
			)

		return () => {
			active = false
			cancelStoreLookup()
			cancelProfileFetch()
			unsubscribe?.()
		}
	}, [])

	return { profile, fetchFailed }
}

function getAccountCreationDate(userId: string) {
	const discordEpoch = 1_420_070_400_000
	const timestamp = Math.floor(Number(userId) / 2 ** 22) + discordEpoch
	return new Date(timestamp).toLocaleDateString(undefined, {
		day: 'numeric',
		month: 'long',
		year: 'numeric',
	})
}

function ProfileNotePreviewContent({ enabled }: { enabled: boolean }) {
	const { Button, Card, IconButton, TableRow, Text } = Design
	const accentColour = useDiscordToken(
		Tokens.default.colors.BACKGROUND_MODIFIER_ACCENT,
	)
	const secondaryColour = useDiscordToken(
		Tokens.default.colors.BACKGROUND_SECONDARY,
	)
	const subtleBorderColour = useDiscordToken(
		Tokens.default.colors.BORDER_SUBTLE,
	)
	const chatIcon = getAssetIdByName('ChatIcon')!
	const moreIcon = getAssetIdByName('MoreHorizontalIcon')!
	const userPlusIcon = getAssetIdByName('UserPlusIcon')!
	const PaperPlusIcon = lookupGeneratedIconComponent('PaperPlusIcon')
	if (!PaperPlusIcon)
		throw new Error('Discord profile-note icon is unavailable')
	const user = useProfileUser()
	const { profile, fetchFailed } = useOwnProfile()
	const bannerUrl = profile?.banner
		? `https://cdn.discordapp.com/banners/${PROFILE_USER_ID}/${profile.banner}.${profile.banner.startsWith('a_') ? 'gif' : 'png'}?size=512`
		: undefined
	const displayName =
		user?.globalName ?? user?.username ?? 'Loading your profile…'

	return (
		<View pointerEvents="none">
			<Card
				variant="secondary"
				shadow="low"
				style={{ padding: 0, overflow: 'hidden' }}
			>
				<View style={{ height: 124 }}>
					{bannerUrl ? (
						<ImageBackground
							source={{ uri: bannerUrl }}
							style={{ flex: 1 }}
							resizeMode="cover"
						/>
					) : (
						<View
							style={{
								flex: 1,
								backgroundColor: accentColour,
							}}
						/>
					)}
					<View
						style={{
							position: 'absolute',
							top: Tokens.default.space.PX_12,
							left: 0,
							right: 0,
							alignItems: 'center',
						}}
					>
						<View
							style={{
								width: 36,
								height: 4,
								borderRadius: 2,
								backgroundColor: secondaryColour,
							}}
						/>
					</View>
					<View style={{ position: 'absolute', top: 8, right: 8 }}>
						<IconButton
							size="md"
							variant="secondary"
							icon={moreIcon}
							accessibilityLabel="Profile options preview"
							onPress={() => {}}
						/>
					</View>
				</View>
				<View
					style={{
						paddingHorizontal: Tokens.default.space.PX_16,
						paddingBottom: Tokens.default.space.PX_16,
					}}
				>
					<View
						style={{
							flexDirection: 'row',
							alignItems: 'flex-end',
							justifyContent: 'space-between',
							marginTop: -44,
						}}
					>
						<View
							style={{
								padding: Tokens.default.space.PX_4,
								borderRadius: Tokens.default.radii.md,
								backgroundColor: secondaryColour,
							}}
						>
							<ProfileAvatar size={80} user={user} />
						</View>
					</View>
					<View style={{ paddingTop: Tokens.default.space.PX_8 }}>
						<Text variant="text-lg/semibold">{displayName}</Text>
						{user?.username ? (
							<Text variant="text-sm/normal" color="text-muted">
								{user.username}
							</Text>
						) : null}
						{profile?.pronouns ? (
							<Text variant="text-sm/normal" color="text-muted">
								{profile.pronouns}
							</Text>
						) : null}
					</View>
					<View
						style={{
							flexDirection: 'row',
							alignItems: 'center',
							gap: Tokens.default.space.PX_12,
							paddingTop: Tokens.default.space.PX_16,
						}}
					>
						<Button
							text="Add Friend"
							icon={userPlusIcon}
							variant="primary"
							size="md"
							grow
							onPress={() => {}}
						/>
						<IconButton
							size="md"
							variant="secondary"
							icon={chatIcon}
							accessibilityLabel="Message preview"
							onPress={() => {}}
						/>
					</View>
					<View
						style={{
							flexDirection: 'row',
							justifyContent: 'space-around',
							marginTop: Tokens.default.space.PX_16,
							paddingBottom: Tokens.default.space.PX_8,
							borderBottomWidth: 1,
							borderBottomColor: subtleBorderColour,
						}}
					>
						{['Main', 'Song Spotlight', 'Activity'].map((tab, index) => (
							<View
								key={tab}
								style={{
									flex: 1,
									alignItems: 'center',
									gap: Tokens.default.space.PX_8,
								}}
							>
								<Text
									variant={index === 0 ? 'text-sm/semibold' : 'text-sm/normal'}
									color={index === 0 ? 'text-default' : 'text-muted'}
								>
									{tab}
								</Text>
								<View
									style={{
										height: 2,
										width: 48,
										borderRadius: 1,
										backgroundColor: index === 0 ? accentColour : 'transparent',
									}}
								/>
							</View>
						))}
					</View>
					<View style={{ gap: Tokens.default.space.PX_16, paddingTop: 16 }}>
						{profile?.bio ? (
							<View style={{ gap: Tokens.default.space.PX_8 }}>
								<Text variant="text-sm/semibold">About Me</Text>
								<Text variant="text-md/normal">{profile.bio}</Text>
							</View>
						) : null}
						<View>
							<Text variant="text-sm/semibold">Member Since</Text>
							<Text variant="text-md/normal" style={{ paddingTop: 4 }}>
								{getAccountCreationDate(PROFILE_USER_ID)}
							</Text>
						</View>
					</View>
					{fetchFailed ? (
						<Text variant="text-sm/normal" color="text-muted">
							Profile details couldn’t be loaded.
						</Text>
					) : null}
					{!enabled ? (
						<View style={{ paddingTop: Tokens.default.space.PX_16 }}>
							<TableRow
								label="Note (only visible to you)"
								trailing={<TableRow.Icon IconComponent={PaperPlusIcon} />}
							/>
						</View>
					) : null}
				</View>
			</Card>
		</View>
	)
}

export default function ProfileNotePreview({ enabled }: { enabled: boolean }) {
	return (
		<DiscordTokenProvider>
			<ProfileNotePreviewContent enabled={enabled} />
		</DiscordTokenProvider>
	)
}
