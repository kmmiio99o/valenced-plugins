import { getAssetIdByName } from '@valenced/assets'
import { Constants } from '@valenced/discord/common/constants'
import { Tokens } from '@valenced/discord/common/tokens'
import { Design } from '@valenced/discord/design'
import { getStore } from '@valenced/discord/flux'
import { lookupModule } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { useEffect, useRef, useState } from 'react'
import { Animated, Vibration, View } from 'react-native'
import { DiscordTokenProvider, useDiscordToken } from '../utils/discordTokens'
import { useFavoritesGuildVisibility } from '../utils/useFavoritesGuildVisibility'
import { markAllChannelsAsRead } from './readAllChannels'
import ReadAllIndicator, { READ_ALL_TRAVEL } from './readAllIndicator'

type Anchor = { x: number; y: number; width: number; height: number }
type TouchEvent = { nativeEvent?: { pageY?: number } }

interface ReadStateStore {
	hasUnreadOrMentions(channelId: string): boolean
	addChangeListener(listener: () => void): void
	removeChangeListener(listener: () => void): void
}

interface PrivateChannelSortStore {
	getPrivateChannelIds(): string[]
	addChangeListener(listener: () => void): void
	removeChangeListener(listener: () => void): void
}

interface GuildNavigationModule {
	transitionToGuild(guildId: string): void
}

type MovedGuildButtonProps = {
	kind: 'dms' | 'favorites'
	hasNameplate?: boolean
	onPress?: () => void
	reportError?: (error: unknown) => void
	interactive?: boolean
	readAllMenuEnabled?: boolean
	previewReadAllMenu?: boolean
	previewHasUnread?: boolean
}

type Gesture = {
	touched: boolean
	armed: boolean
	startY: number
}

type GuildNavigation = (guildId: string) => void

function UnreadDot() {
	const notificationColour = useDiscordToken(
		Tokens.default.colors.BACKGROUND_FEEDBACK_NOTIFICATION,
	)
	return (
		<View
			pointerEvents="none"
			style={{
				position: 'absolute',
				top: 0,
				right: 0,
				width: 10,
				height: 10,
				borderRadius: 5,
				zIndex: 2,
				elevation: 2,
				backgroundColor: notificationColour,
			}}
		/>
	)
}

function useHasUnreadPrivateMessages(enabled: boolean) {
	const [hasUnread, setHasUnread] = useState(false)

	useEffect(() => {
		if (!enabled) return

		let active = true
		let readStateStore: ReadStateStore | undefined
		let privateChannelSortStore: PrivateChannelSortStore | undefined
		const update = () => {
			const readState = readStateStore
			const channelSort = privateChannelSortStore
			if (!active || !readState || !channelSort) return
			setHasUnread(
				channelSort
					.getPrivateChannelIds()
					.some(channelId => readState.hasUnreadOrMentions(channelId)),
			)
		}
		const cancelReadStateLookup = getStore<ReadStateStore>(
			'ReadStateStore',
			store => {
				readStateStore = store
				store.addChangeListener(update)
				update()
			},
		)
		const cancelPrivateChannelSortLookup = getStore<PrivateChannelSortStore>(
			'PrivateChannelSortStore',
			store => {
				privateChannelSortStore = store
				store.addChangeListener(update)
				update()
			},
		)

		return () => {
			active = false
			cancelReadStateLookup()
			cancelPrivateChannelSortLookup()
			readStateStore?.removeChangeListener(update)
			privateChannelSortStore?.removeChangeListener(update)
		}
	}, [enabled])

	return enabled && hasUnread
}

function findGuildNavigation(): GuildNavigation | undefined {
	const result = lookupModule(
		withProps<GuildNavigationModule>('transitionToGuild'),
		{
			returnNamespace: true,
		},
	)
	if (result.length !== 2) return

	const exports = result[0]
	const module =
		'transitionToGuild' in exports
			? exports
			: 'default' in exports
				? exports.default
				: undefined
	const navigate = module?.transitionToGuild
	return typeof navigate === 'function' ? navigate : undefined
}

function MovedGuildButton({
	kind,
	hasNameplate,
	onPress,
	reportError,
	interactive = true,
	readAllMenuEnabled = false,
	previewReadAllMenu = false,
	previewHasUnread = false,
}: MovedGuildButtonProps) {
	const { IconButton } = Design
	const [menuOpen, setMenuOpen] = useState(false)
	const [readAllSelected, setReadAllSelected] = useState(false)
	const [anchor, setAnchor] = useState<Anchor>()
	const longPressTriggered = useRef(false)
	const gesture = useRef<Gesture>({ touched: false, armed: false, startY: 0 })
	const buttonRef = useRef<View>(null)
	const distance = useRef(new Animated.Value(0)).current
	const icon = getAssetIdByName(kind === 'favorites' ? 'StarIcon' : 'ChatIcon')!
	const menuVisible =
		kind === 'dms' && readAllMenuEnabled && (menuOpen || previewReadAllMenu)
	const hasUnreadPrivateMessages = useHasUnreadPrivateMessages(kind === 'dms')
	const hasUnreadMessages =
		kind === 'dms' && (hasUnreadPrivateMessages || previewHasUnread)
	const favoritesGuildVisible = useFavoritesGuildVisibility()

	const measureButton = () => {
		buttonRef.current?.measureInWindow((x, y, width, height) => {
			if (width > 0 && height > 0) setAnchor({ x, y, width, height })
		})
	}

	useEffect(() => {
		if (previewReadAllMenu) distance.setValue(READ_ALL_TRAVEL)
		else if (!menuOpen) distance.setValue(0)
	}, [distance, menuOpen, previewReadAllMenu])

	const finishGesture = () => {
		gesture.current = { ...gesture.current, touched: false, armed: false }
		setMenuOpen(false)
		setReadAllSelected(false)
		distance.setValue(0)
	}

	const pageY = (event: TouchEvent) =>
		event.nativeEvent?.pageY ?? gesture.current.startY

	const handleTouchStart = (event: TouchEvent) => {
		gesture.current = {
			touched: true,
			armed: false,
			startY: pageY(event),
		}
		measureButton()
	}

	const handleLongPress = () => {
		longPressTriggered.current = true
		if (!gesture.current.touched) return
		gesture.current.armed = true
		distance.setValue(0)
		setMenuOpen(true)
		setReadAllSelected(false)
		Vibration.vibrate(10)
	}

	const handleTouchMove = (event: TouchEvent) => {
		if (!gesture.current.armed) return
		const up = Math.max(0, gesture.current.startY - pageY(event))
		distance.setValue(Math.min(READ_ALL_TRAVEL, up))
		const selected = up >= READ_ALL_TRAVEL
		if (selected !== readAllSelected) {
			setReadAllSelected(selected)
			if (selected) Vibration.vibrate(20)
		}
	}

	const handleTouchEnd = (event: TouchEvent) => {
		const shouldMarkAllRead =
			gesture.current.armed &&
			gesture.current.startY - pageY(event) >= READ_ALL_TRAVEL
		finishGesture()
		if (shouldMarkAllRead) markAllChannelsAsRead()
	}

	const handleTouchCancel = () => {
		longPressTriggered.current = false
		finishGesture()
	}

	const handlePress = () => {
		if (longPressTriggered.current) {
			longPressTriggered.current = false
			return
		}
		if (onPress) {
			onPress()
			return
		}
		const navigateToGuild = findGuildNavigation()
		if (!navigateToGuild) {
			reportError?.(new Error('Guild bar navigation module is unavailable'))
			return
		}

		const guildId = kind === 'favorites' ? Constants?.FAVORITES : Constants?.ME
		if (typeof guildId !== 'string') {
			reportError?.(new Error('Discord guild navigation ID is unavailable'))
			return
		}
		navigateToGuild(guildId)
	}

	if (kind === 'favorites' && favoritesGuildVisible !== true) return null

	return (
		<View
			ref={buttonRef}
			onLayout={measureButton}
			onTouchStart={interactive ? handleTouchStart : undefined}
			onTouchMove={interactive ? handleTouchMove : undefined}
			onTouchEnd={interactive ? handleTouchEnd : undefined}
			onTouchCancel={interactive ? handleTouchCancel : undefined}
			style={{ position: 'relative', zIndex: menuOpen ? 10 : 0 }}
		>
			{menuVisible ? (
				<ReadAllIndicator
					anchor={anchor}
					armed={menuOpen || previewReadAllMenu}
					distance={distance}
					selected={previewReadAllMenu || readAllSelected}
				/>
			) : null}
			<IconButton
				size="sm"
				variant={hasNameplate ? 'secondary-overlay' : 'tertiary'}
				icon={icon}
				accessibilityLabel={
					kind === 'favorites'
						? 'Open Favorites'
						: hasUnreadMessages
							? 'Open Direct Messages, unread messages'
							: 'Open Direct Messages'
				}
				delayLongPress={250}
				onPressIn={() => {
					longPressTriggered.current = false
				}}
				onLongPress={
					kind === 'dms' && interactive && readAllMenuEnabled
						? handleLongPress
						: undefined
				}
				onPress={handlePress}
			/>
			{hasUnreadMessages ? (
				<DiscordTokenProvider>
					<UnreadDot />
				</DiscordTokenProvider>
			) : null}
		</View>
	)
}

export { MovedGuildButton }
