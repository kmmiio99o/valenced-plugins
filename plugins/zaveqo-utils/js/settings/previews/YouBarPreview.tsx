import { Tokens } from '@valenced/discord/common/tokens'
import { getModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { findComponent } from '../../patches/componentFinder'
import { MovedGuildButton } from '../../patches/movedGuildButton'
import { SettingsShortcutButton } from '../../patches/settingsShortcut'
import { SHRUNK_CONDENSED_REASON } from '../../patches/youBar'
import { useProfileUser } from '../ProfileHeader'
import type { ComponentType } from 'react'
import type { AvatarSizesModule } from '../../patches/youBar'
import type { ProfileUser } from '../ProfileHeader'
import type { Settings } from '../types'

interface YouBarConstantsModule {
	YOU_BAR_AVATAR_LARGE_PX: number
	YOU_BAR_HEIGHT: number
}

interface NameplateHookModule {
	useNameplate(props: { user: ProfileUser }): unknown
}

interface UseTokenModule {
	useToken(token: number): number
}

interface NativeNameplateModule {
	default: ComponentType<any>
}

function YouBarNameplatePreview({
	avatarSize,
	barWidth,
	Nameplate,
	onNameplateChange,
	useTokenHook,
	useNameplateHook,
	user,
}: {
	avatarSize: number
	barWidth: number
	Nameplate?: ComponentType<any>
	onNameplateChange: (hasNameplate: boolean) => void
	useTokenHook: UseTokenModule['useToken']
	useNameplateHook: NameplateHookModule['useNameplate']
	user: ProfileUser
}) {
	const nameplate = useNameplateHook({ user })
	const borderRadius = useTokenHook(
		Tokens.default.modules.mobile.YOU_BAR_BORDER_RADIUS,
	)

	useEffect(() => {
		onNameplateChange(Boolean(nameplate))
	}, [nameplate, onNameplateChange])

	if (!nameplate || !Nameplate) return null

	return (
		<View
			pointerEvents="none"
			style={{
				position: 'absolute',
				top: 0,
				bottom: 0,
				left: avatarSize,
				right: -1,
				width: barWidth - avatarSize,
				borderTopLeftRadius: 0,
				borderBottomLeftRadius: 0,
				borderTopRightRadius: borderRadius,
				borderBottomRightRadius: borderRadius,
				overflow: 'hidden',
			}}
		>
			<Nameplate nameplate={nameplate} isFocused animate={false} />
		</View>
	)
}

export default function YouBarPreview({ settings }: { settings: Settings }) {
	const user = useProfileUser()
	const [barWidth, setBarWidth] = useState(0)
	const [barHeight, setBarHeight] = useState<number>()
	const [avatarSize, setAvatarSize] = useState<number>()
	const [condensedAvatarSize, setCondensedAvatarSize] = useState<number>()
	const [hasNameplate, setHasNameplate] = useState(false)
	const [YouBarBackground, setYouBarBackground] = useState<ComponentType<any>>()
	const [Nameplate, setNameplate] = useState<ComponentType<any>>()
	const [YouBarUser, setYouBarUser] = useState<ComponentType<any>>()
	const [YouBarNotificationsButton, setNotificationsButton] =
		useState<ComponentType<any>>()
	const [useTokenHook, setUseTokenHook] = useState<UseTokenModule['useToken']>()
	const [useNameplateHook, setUseNameplateHook] =
		useState<NameplateHookModule['useNameplate']>()

	useEffect(() => {
		const cancelBackgroundLookup = findComponent(
			'YouBarBackground',
			component => setYouBarBackground(() => component),
		)
		const cancelUserLookup = findComponent('YouBarUser', component =>
			setYouBarUser(() => component),
		)
		const cancelButtonLookup = findComponent(
			'YouBarNotificationsButton',
			component => setNotificationsButton(() => component),
		)
		const cancelConstantsLookup =
			getModuleWithImportedPath<YouBarConstantsModule>(
				'modules/main_tabs_v2/native/you_bar/YouBarConstants.tsx',
				module => {
					setBarHeight(module.YOU_BAR_HEIGHT)
					setAvatarSize(module.YOU_BAR_AVATAR_LARGE_PX)
				},
			)
		const cancelNameplateHookLookup =
			getModuleWithImportedPath<NameplateHookModule>(
				'modules/collectibles/nameplates/hooks/useNameplate.tsx',
				module => setUseNameplateHook(() => module.useNameplate),
			)
		const cancelUseTokenLookup = getModuleWithImportedPath<UseTokenModule>(
			'design/tokens/native/useToken.tsx',
			module => setUseTokenHook(() => module.useToken),
		)
		const cancelNameplateLookup =
			getModuleWithImportedPath<NativeNameplateModule>(
				'modules/collectibles/nameplates/native/Nameplate.tsx',
				module => setNameplate(() => module.default),
			)
		const cancelAvatarSizesLookup =
			getModuleWithImportedPath<AvatarSizesModule>(
				'design/void/native.tsx',
				module =>
					setCondensedAvatarSize(
						module.AVATAR_SIZE_MAP[module.AvatarSizes.NORMAL],
					),
			)

		return () => {
			cancelBackgroundLookup()
			cancelUserLookup()
			cancelButtonLookup()
			cancelConstantsLookup()
			cancelNameplateHookLookup()
			cancelUseTokenLookup()
			cancelNameplateLookup()
			cancelAvatarSizesLookup()
		}
	}, [])

	const shrunk = settings.shrinkYouBarAvatar
	const shrunkAvatarSize =
		shrunk && condensedAvatarSize ? condensedAvatarSize : undefined

	return (
		<View pointerEvents="none">
			{barHeight ? (
				<View
					onLayout={event => setBarWidth(event.nativeEvent.layout.width)}
					style={{
						position: 'relative',
						height: barHeight,
						overflow: 'visible',
					}}
				>
					{YouBarBackground && barWidth > 0 && avatarSize ? (
						<YouBarBackground
							hasNameplate={hasNameplate}
							barWidth={barWidth}
							condensedReason={shrunk ? SHRUNK_CONDENSED_REASON : null}
							avatarSize={shrunkAvatarSize ?? avatarSize}
							suppressZaveqoShrink
						/>
					) : null}
					{user &&
					useNameplateHook &&
					useTokenHook &&
					barWidth > 0 &&
					avatarSize ? (
						<YouBarNameplatePreview
							avatarSize={shrunkAvatarSize ?? avatarSize}
							barWidth={barWidth}
							Nameplate={Nameplate}
							onNameplateChange={setHasNameplate}
							useTokenHook={useTokenHook}
							useNameplateHook={useNameplateHook}
							user={user}
						/>
					) : null}
					<View
						style={{
							position: 'absolute',
							top: 0,
							right: 0,
							bottom: 0,
							left: 0,
							flexDirection: 'row',
							alignItems: 'center',
							paddingHorizontal: Tokens.default.space.PX_12,
						}}
					>
						<View
							style={{
								flex: 1,
								minWidth: 0,
								marginRight: Tokens.default.space.PX_12,
							}}
						>
							{YouBarUser ? (
								<YouBarUser
									isCondensed={shrunk}
									onAvatarPress={() => {}}
									suppressZaveqoShrink
								/>
							) : null}
						</View>
						<View
							style={{
								flexDirection: 'row',
								alignItems: 'center',
								gap: Tokens.default.space.PX_4,
							}}
						>
							{settings.moveFavoritesToYouBar ? (
								<MovedGuildButton
									kind="favorites"
									hasNameplate={hasNameplate}
									onPress={() => {}}
									interactive={false}
								/>
							) : null}
							{settings.moveDmsToYouBar ? (
								<MovedGuildButton
									kind="dms"
									hasNameplate={hasNameplate}
									onPress={() => {}}
									interactive={false}
									readAllMenuEnabled={settings.moveReadAllToYouBar}
									previewHasUnread
									previewReadAllMenu={
										settings.moveDmsToYouBar && settings.moveReadAllToYouBar
									}
								/>
							) : null}
							{YouBarNotificationsButton ? (
								<YouBarNotificationsButton
									hasNameplate={hasNameplate}
									suppressZaveqoControls
								/>
							) : null}
							{settings.youBarSettingsShortcut ? (
								<SettingsShortcutButton
									hasNameplate={hasNameplate}
									onPress={() => {}}
								/>
							) : null}
						</View>
					</View>
				</View>
			) : null}
		</View>
	)
}
