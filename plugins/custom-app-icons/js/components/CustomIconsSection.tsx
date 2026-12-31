import { Tokens } from '@valenced/discord/common/tokens'
import { Design, FormRadio } from '@valenced/discord/design'
import { useEffect } from 'react'
import { Image, View } from 'react-native'
import {
	applyCustomIcon,
	getState,
	ICON_ID_PREFIX,
	syncWithLauncher,
} from '../state'
import type { ComponentType } from 'react'

export interface CustomIconRowProps {
	name: string
	uri: string
	selected: boolean
	onPress(): void
	onLongPress?(): void
}

export interface IconSectionProps {
	title: string
	icons: Array<{
		id: string
		name: string
		iconSource: { uri: string }
		isPremium: boolean
	}>
	currentAppIcon: string
	hasNitro: boolean
	onSelect(id: string): void
}

let AppIconSection: ComponentType<IconSectionProps> | null = null

export function setIconSection(section: ComponentType<IconSectionProps>): void {
	AppIconSection = section
}

export function CustomIconRow({
	name,
	uri,
	selected,
	onPress,
	onLongPress,
}: CustomIconRowProps) {
	const { TableRow } = Design
	const tokens = Tokens.default
	const rowProps = {
		onLongPress,
		accessibilityRole: 'radio',
		accessibilityState: { checked: selected },
	}

	return (
		<TableRow
			label={name}
			icon={
				<View
					style={[
						styles.icon,
						{
							borderColor: tokens.colors.BACKGROUND_BASE_LOWEST,
							borderRadius: tokens.radii.md,
						},
					]}
				>
					<Image
						source={{ uri }}
						resizeMode="contain"
						style={styles.iconImage}
					/>
				</View>
			}
			trailing={<FormRadio selected={selected} />}
			onPress={onPress}
			{...rowProps}
		/>
	)
}

/**
 * The App Icon picker reuses Discord's own icon section and AppIconRow;
 * plugin settings use CustomIconRow instead.
 */
export function CustomIconsSection() {
	const state = getState()
	const Section = AppIconSection

	useEffect(() => {
		void syncWithLauncher()
	}, [])

	const entries = Object.entries(state.icons)
	if (!Section || entries.length === 0) return null

	return (
		<Section
			title="Custom icons"
			icons={entries.map(([key, icon]) => ({
				id: ICON_ID_PREFIX + key,
				name: icon.name,
				iconSource: { uri: icon.dataUri },
				isPremium: false,
			}))}
			currentAppIcon={state.activeId ?? ''}
			hasNitro
			onSelect={id => {
				void applyCustomIcon(id)
			}}
		/>
	)
}

const styles = {
	icon: {
		width: 56,
		height: 56,
		overflow: 'hidden' as const,
	},
	iconImage: {
		width: '100%' as const,
		height: '100%' as const,
	},
}
