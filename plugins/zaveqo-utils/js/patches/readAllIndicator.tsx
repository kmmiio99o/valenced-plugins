import { Tokens } from '@valenced/discord/common/tokens'
import { Design } from '@valenced/discord/design'
import { lookupModule } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { lookupGeneratedIconComponent } from '@valenced/utils/discord'
import * as React from 'react'
import * as ReactNative from 'react-native'
import { DiscordTokenProvider, useDiscordToken } from '../utils/discordTokens'
import type { ComponentType, ReactNode } from 'react'
import type { Animated } from 'react-native'

export const READ_ALL_TRAVEL = 56
const LABEL = 'Mark all as read'

type Anchor = { x: number; y: number; width: number; height: number }
type PortalComponent = ComponentType<{
	children?: ReactNode
	hostName?: string
}>
type IconComponent = NonNullable<
	ReturnType<typeof lookupGeneratedIconComponent>
>

interface PortalModule {
	Portal?: PortalComponent
	PortalHost?: unknown
	PortalProvider?: unknown
	default?: { Portal?: PortalComponent }
}

function findPortal(): PortalComponent | undefined {
	const result = lookupModule(
		withProps<PortalModule>('Portal', 'PortalHost', 'PortalProvider'),
		{ returnNamespace: true },
	)
	if (result.length !== 2 || !result[0]) return

	const exports = result[0]
	const module = 'Portal' in exports ? exports : exports.default
	return module?.Portal
}

function StopLabel({
	top,
	right,
	opacity,
	selected,
	colour,
}: {
	top: number
	right: number
	opacity: Animated.WithAnimatedValue<number>
	selected: boolean
	colour: string
}) {
	const { Animated } = ReactNative
	const { Text } = Design
	const secondaryColour = useDiscordToken(
		Tokens.default.colors.BACKGROUND_SECONDARY,
	)
	return (
		<Animated.View
			style={{
				position: 'absolute',
				right,
				top: top - 14,
				height: 28,
				justifyContent: 'center',
				paddingHorizontal: 12,
				borderRadius: 14,
				backgroundColor: selected ? colour : secondaryColour,
				opacity,
			}}
		>
			<Text variant="body-sm/semibold" color="text-default" numberOfLines={1}>
				{LABEL}
			</Text>
		</Animated.View>
	)
}

function Capsule({
	anchor,
	armed,
	distance,
	selected,
	Icon,
}: {
	anchor: Anchor
	armed: boolean
	distance: Animated.Value
	selected: boolean
	Icon: IconComponent
}) {
	const { Animated, Dimensions, View } = ReactNative
	const brandColour = useDiscordToken(Tokens.default.colors.BACKGROUND_BRAND)
	const accentColour = useDiscordToken(
		Tokens.default.colors.BACKGROUND_MODIFIER_ACCENT,
	)
	const secondaryColour = useDiscordToken(
		Tokens.default.colors.BACKGROUND_SECONDARY,
	)
	const textColour = useDiscordToken(Tokens.default.colors.TEXT_DEFAULT)
	const grow = React.useRef(new Animated.Value(0)).current
	const size = Math.max(anchor.width, anchor.height)
	const knob = size - 8
	const radius = size / 2
	const knobRadius = Math.max(0, radius - 4)
	const knobY = distance.interpolate({
		inputRange: [0, READ_ALL_TRAVEL],
		outputRange: [0, -READ_ALL_TRAVEL],
		extrapolate: 'clamp',
	})
	const labelOpacity = distance.interpolate({
		inputRange: [0, READ_ALL_TRAVEL * 0.4, READ_ALL_TRAVEL],
		outputRange: [0, 0.8, 1],
		extrapolate: 'clamp',
	})
	const left = anchor.x + anchor.width / 2 - size / 2
	const bottom = anchor.y + anchor.height
	const labelRight = Dimensions.get('window').width - left + 8
	const knobCentre = bottom - 4 - knob / 2 - READ_ALL_TRAVEL

	React.useEffect(() => {
		Animated.spring(grow, {
			toValue: armed ? 1 : 0,
			useNativeDriver: false,
			friction: 8,
			tension: 160,
		}).start()
	}, [armed, grow])

	return (
		<View
			pointerEvents="none"
			style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
		>
			<Animated.View
				style={{
					position: 'absolute',
					left,
					top: grow.interpolate({
						inputRange: [0, 1],
						outputRange: [bottom - size, bottom - size - READ_ALL_TRAVEL],
					}),
					width: size,
					height: grow.interpolate({
						inputRange: [0, 1],
						outputRange: [size, size + READ_ALL_TRAVEL],
					}),
					opacity: grow.interpolate({
						inputRange: [0, 0.15, 1],
						outputRange: [0, 1, 1],
					}),
					borderRadius: radius,
					backgroundColor: brandColour,
					overflow: 'hidden',
					alignItems: 'center',
					justifyContent: 'flex-end',
					paddingBottom: 4,
					elevation: 8,
				}}
			>
				<Animated.View
					style={{
						width: knob,
						height: knob,
						borderRadius: knobRadius,
						alignItems: 'center',
						justifyContent: 'center',
						backgroundColor: selected ? accentColour : secondaryColour,
						transform: [{ translateY: knobY }],
					}}
				>
					<Icon size="sm" color={textColour} />
				</Animated.View>
			</Animated.View>
			<StopLabel
				top={knobCentre}
				right={labelRight}
				opacity={Animated.multiply(labelOpacity, grow)}
				selected={selected}
				colour={brandColour}
			/>
		</View>
	)
}

export default function ReadAllIndicator({
	anchor,
	armed,
	distance,
	selected,
}: {
	anchor?: Anchor
	armed: boolean
	distance: Animated.Value
	selected: boolean
}) {
	const Portal = findPortal()
	const Icon = lookupGeneratedIconComponent('ChatCheckIcon')
	if (!Portal || !anchor || !Icon) return null

	return (
		<Portal hostName="default">
			<DiscordTokenProvider>
				<Capsule
					anchor={anchor}
					armed={armed}
					distance={distance}
					selected={selected}
					Icon={Icon}
				/>
			</DiscordTokenProvider>
		</Portal>
	)
}
