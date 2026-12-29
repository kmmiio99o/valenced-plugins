import { getAssetIdByName } from '@valenced/assets'
import TableRowAssetIcon from '@valenced/components/TableRowAssetIcon'
import { Tokens } from '@valenced/discord/common/tokens'
import { Design } from '@valenced/discord/design'
import { useEffect, useState } from 'react'
import {
	NativeModules,
	ScrollView,
	TurboModuleRegistry,
	View,
} from 'react-native'
import { mp4ToGifSupported, probeMp4ToGifSupport } from '../../native'
import { findComponent } from '../../patches/componentFinder'
import { DiscordTokenProvider } from '../../utils/discordTokens'
import type { ComponentType, ReactNode } from 'react'
import type { TurboModule } from 'react-native'
import type { Mp4ToGifConfig, Settings } from '../types'

interface NativeImageCarouselTileProps {
	itemKey: string
	uri: string
	fileName: string
	isImage: boolean
	isVideo: boolean
	isHighlighted: boolean
	accessibilityLabel: string
	accessibilityHint: string
	removeAccessibilityLabel: string
	onPress?: () => void
	onRemove: () => void
}

interface NativeImageCarouselRowProps {
	visible: boolean
	children: ReactNode
}

interface DeviceMediaPage {
	edges?: {
		node?: {
			image?: {
				uri?: string
			}
		}
	}[]
}

interface NativePermissionManagerModule extends TurboModule {
	requestPhotoAuthorization(): Promise<unknown>
}

interface CameraRollUtilsModule {
	getPhotos(options: {
		first: number
		assetType: 'All'
		extensions: string[]
	}): Promise<DeviceMediaPage>
}

function isCameraRollUtilsModule(
	value: unknown,
): value is CameraRollUtilsModule {
	return (
		typeof value === 'object' &&
		value !== null &&
		'getPhotos' in value &&
		typeof value.getPhotos === 'function'
	)
}

const PRESETS: {
	value: Mp4ToGifConfig['preset']
	label: string
	description: string
	fps: number
	maxSide: number
	maxDurationSeconds: number
	maxFileSizeMb: number
}[] = [
	{
		value: 'compact',
		label: 'Compact',
		description: 'Small file, shorter clip',
		fps: 8,
		maxSide: 240,
		maxDurationSeconds: 6,
		maxFileSizeMb: 4,
	},
	{
		value: 'balanced',
		label: 'Balanced',
		description: 'A practical balance of size and detail',
		fps: 12,
		maxSide: 360,
		maxDurationSeconds: 8,
		maxFileSizeMb: 8,
	},
	{
		value: 'smooth',
		label: 'Smooth',
		description: 'More frames and a larger image',
		fps: 20,
		maxSide: 480,
		maxDurationSeconds: 8,
		maxFileSizeMb: 12,
	},
	{
		value: 'high-quality',
		label: 'High quality',
		description: 'Up to 30 FPS and 640 px',
		fps: 30,
		maxSide: 640,
		maxDurationSeconds: 10,
		maxFileSizeMb: 16,
	},
]

function useRandomVideoUri(enabled: boolean) {
	const [uri, setUri] = useState<string>()
	const [status, setStatus] = useState<'loading' | 'empty' | 'error'>('loading')

	useEffect(() => {
		if (!enabled) return
		let mounted = true
		const loadRandomVideo = async () => {
			try {
				const permissionManager =
					TurboModuleRegistry.getEnforcing<NativePermissionManagerModule>(
						'NativePermissionManagerModule',
					)
				await permissionManager.requestPhotoAuthorization()
				if (!mounted) return

				const cameraRoll: unknown = NativeModules.CameraRollUtils
				if (!isCameraRollUtilsModule(cameraRoll))
					throw new Error('Discord camera roll access is unavailable')

				const page = await cameraRoll.getPhotos({
					first: 50,
					assetType: 'All',
					extensions: ['mp4'],
				})
				if (!mounted) return
				const videos =
					page.edges
						?.map(edge => edge.node?.image?.uri)
						.filter((video): video is string => !!video) ?? []
				if (!videos.length) {
					setStatus('empty')
					return
				}
				setUri(videos[Math.floor(Math.random() * videos.length)])
			} catch {
				if (mounted) setStatus('error')
			}
		}
		void loadRandomVideo()

		return () => {
			mounted = false
		}
	}, [enabled])

	return { uri, status }
}

function Mp4ToGifPreviewContent({ settings }: { settings: Settings }) {
	const { IconButton, Text } = Design
	const [AttachmentTile, setAttachmentTile] =
		useState<ComponentType<NativeImageCarouselTileProps>>()
	const [AttachmentRow, setAttachmentRow] =
		useState<ComponentType<NativeImageCarouselRowProps>>()
	const [supported, setSupported] = useState<boolean | null>(
		mp4ToGifSupported ? null : false,
	)
	const randomVideo = useRandomVideoUri(supported === true)

	useEffect(() => {
		let mounted = true
		void probeMp4ToGifSupport().then(value => {
			if (mounted) setSupported(value)
		})
		return () => {
			mounted = false
		}
	}, [])

	useEffect(() => {
		const cancelTileLookup = findComponent('ImageCarouselTile', component =>
			setAttachmentTile(() => component),
		)
		const cancelRowLookup = findComponent('ImageCarouselRow', component =>
			setAttachmentRow(() => component),
		)
		return () => {
			cancelTileLookup()
			cancelRowLookup()
		}
	}, [])

	if (supported === false) {
		return (
			<View style={{ paddingHorizontal: Tokens.default.space.PX_16 }}>
				<Text variant="body-sm/medium" color="text-muted">
					Device unsupported.
				</Text>
			</View>
		)
	}

	const attachment =
		AttachmentTile && randomVideo.uri ? (
			<View
				pointerEvents="none"
				style={{
					flexDirection: 'row',
					alignItems: 'center',
					gap: Tokens.default.space.PX_8,
				}}
			>
				<AttachmentTile
					itemKey="mp4-to-gif-preview"
					uri={randomVideo.uri}
					fileName="video.mp4"
					isImage={false}
					isVideo
					isHighlighted={false}
					accessibilityLabel="video.mp4"
					accessibilityHint=""
					removeAccessibilityLabel="Remove video.mp4"
					onRemove={() => {}}
				/>
				<View style={{ opacity: settings.mp4ToGifEnabled ? 1 : 0.45 }}>
					<IconButton
						size="sm"
						variant="secondary"
						icon={getAssetIdByName('ImageIcon')!}
						accessibilityLabel="Convert MP4 to GIF"
						disabled={!settings.mp4ToGifEnabled}
						onPress={() => {}}
					/>
				</View>
			</View>
		) : null

	return (
		<View style={{ paddingHorizontal: Tokens.default.space.PX_16 }}>
			{AttachmentRow ? (
				<AttachmentRow visible>
					{attachment ?? (
						<Text variant="body-sm/medium" color="text-muted">
							{randomVideo.status === 'loading'
								? 'Loading video preview...'
								: randomVideo.status === 'empty'
									? 'No MP4 videos are available for preview.'
									: 'Could not load a video preview.'}
						</Text>
					)}
				</AttachmentRow>
			) : (
				<ScrollView
					horizontal
					showsHorizontalScrollIndicator={false}
					contentContainerStyle={{
						alignItems: 'center',
						gap: Tokens.default.space.PX_8,
					}}
				>
					{attachment ?? (
						<Text variant="body-sm/medium" color="text-muted">
							{randomVideo.status === 'loading'
								? 'Loading video preview...'
								: randomVideo.status === 'empty'
									? 'No MP4 videos are available for preview.'
									: 'Could not load a video preview.'}
						</Text>
					)}
				</ScrollView>
			)}
		</View>
	)
}

export function Mp4ToGifSettings({
	enabled,
	config,
	onEnabledChange,
	onConfigChange,
}: {
	enabled: boolean
	config: Mp4ToGifConfig
	onEnabledChange(value: boolean): void
	onConfigChange(config: Mp4ToGifConfig): void
}) {
	const [supported, setSupported] = useState<boolean | null>(
		mp4ToGifSupported ? null : false,
	)

	useEffect(() => {
		let mounted = true
		void probeMp4ToGifSupport().then(value => {
			if (mounted) setSupported(value)
		})
		return () => {
			mounted = false
		}
	}, [])

	const {
		TableRadioGroup,
		TableRadioRow,
		TableRowGroup,
		TableSwitchRow,
		Text,
	} = Design

	if (supported === false) {
		return (
			<TableRowGroup title="Feature settings">
				<TableSwitchRow
					label="Enable MP4 to GIF"
					subLabel="Device unsupported."
					icon={<TableRowAssetIcon name="ImageIcon" />}
					value={false}
					disabled
					onValueChange={onEnabledChange}
				/>
			</TableRowGroup>
		)
	}

	const preset =
		PRESETS.find(item => item.value === config.preset) ?? PRESETS[1]
	const commit = (next: Mp4ToGifConfig) => onConfigChange(next)

	return (
		<View style={{ gap: 8 }}>
			<TableRowGroup title="Feature settings">
				<TableSwitchRow
					label="Enable MP4 to GIF"
					subLabel="Add a conversion button to pending MP4 attachments."
					icon={<TableRowAssetIcon name="ImageIcon" />}
					value={enabled}
					onValueChange={onEnabledChange}
				/>
			</TableRowGroup>

			<TableRadioGroup
				key={config.preset}
				title="Presets"
				defaultValue={config.preset}
				onChange={value => {
					const selected = PRESETS.find(item => item.value === value)
					if (!selected) return
					commit({
						preset: selected.value,
						advanced: false,
						fps: selected.fps,
						maxSide: selected.maxSide,
						maxDurationSeconds: selected.maxDurationSeconds,
						maxFileSizeMb: selected.maxFileSizeMb,
					})
				}}
			>
				{PRESETS.map(item => (
					<TableRadioRow
						key={item.value}
						value={item.value}
						label={item.label}
						subLabel={item.description}
					/>
				))}
			</TableRadioGroup>

			<TableRowGroup>
				<TableSwitchRow
					label="Advanced"
					subLabel="Choose frame rate, resolution, clip length, and size limit."
					value={config.advanced}
					onValueChange={value => commit({ ...config, advanced: value })}
				/>
			</TableRowGroup>

			{config.advanced ? (
				<View
					style={{ gap: 12, paddingHorizontal: Tokens.default.space.PX_16 }}
				>
					<NumericRadioGroup
						label="Frame rate"
						value={config.fps}
						options={[5, 8, 10, 12, 15, 20, 24, 30]}
						format={value => `${value} FPS`}
						onChange={value => commit({ ...config, fps: value })}
					/>
					<NumericRadioGroup
						label="Maximum side"
						value={config.maxSide}
						options={[160, 240, 320, 400, 480, 560, 640]}
						format={value => `${value} px`}
						onChange={value => commit({ ...config, maxSide: value })}
					/>
					<NumericRadioGroup
						label="Clip duration"
						value={config.maxDurationSeconds}
						options={[2, 3, 5, 8, 10, 12, 15]}
						format={value => `${value} sec`}
						onChange={value => commit({ ...config, maxDurationSeconds: value })}
					/>
					<NumericRadioGroup
						label="Maximum file size"
						value={config.maxFileSizeMb}
						options={[1, 2, 4, 6, 8, 10, 12, 16]}
						format={value => `${value} MB`}
						onChange={value => commit({ ...config, maxFileSizeMb: value })}
					/>
				</View>
			) : null}

			<Text
				variant="body-xs/medium"
				color="text-muted"
				style={{ paddingHorizontal: Tokens.default.space.PX_16 }}
			>
				{config.advanced
					? "Frame rate and resolution are reduced as needed to fit the selected size. Discord's upload limit for your account also applies."
					: `${preset.label} preset settings apply when you convert. Output is capped at Discord's upload limit for your account.`}
			</Text>
		</View>
	)
}

function NumericRadioGroup({
	label,
	value,
	options,
	format,
	onChange,
}: {
	label: string
	value: number
	options: number[]
	format(value: number): string
	onChange(value: number): void
}) {
	const { TableRadioGroup, TableRadioRow } = Design
	return (
		<TableRadioGroup
			key={`${label}-${value}`}
			title={label}
			defaultValue={String(value)}
			onChange={selected => onChange(Number(selected))}
		>
			{options.map(option => (
				<TableRadioRow
					key={option}
					value={String(option)}
					label={format(option)}
				/>
			))}
		</TableRadioGroup>
	)
}

export default function Mp4ToGifPreview({ settings }: { settings: Settings }) {
	return (
		<DiscordTokenProvider>
			<Mp4ToGifPreviewContent settings={settings} />
		</DiscordTokenProvider>
	)
}
