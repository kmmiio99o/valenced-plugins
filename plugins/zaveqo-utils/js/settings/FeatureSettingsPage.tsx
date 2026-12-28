import Page from '@valenced/components/Page'
import TableRowAssetIcon from '@valenced/components/TableRowAssetIcon'
import { Design } from '@valenced/discord/design'
import {
	createContext,
	Fragment,
	useContext,
	useMemo,
	useRef,
	useState,
} from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { useFavoritesGuildVisibility } from '../utils/useFavoritesGuildVisibility'
import FeaturePreview from './FeaturePreview'
import { Mp4ToGifSettings } from './previews/Mp4ToGifPreview'
import { getReadAllNotificationsPluginStatus, normalizeSettings } from './types'
import type { PluginApi } from '@valenced/plugins/types'
import type { Feature } from './featureCatalog'
import type { Mp4ToGifConfig, Settings } from './types'

type BlockedSetting = 'favorites' | 'read-all' | 'read-all-dms'

interface TooltipContextValue {
	visible: BlockedSetting | null
	show(setting: BlockedSetting): void
	hide(): void
}

const SettingsTooltipContext = createContext<TooltipContextValue | null>(null)

const TooltipLabels: Record<BlockedSetting, string> = {
	favorites:
		'Enable “Show Favorites server” in Discord’s Appearance settings to use this option.',
	'read-all':
		'Enable Developer Mode in Valenced settings and install Read All Notifications to use this option.',
	'read-all-dms': 'Enable “Move DMs to YouBar” to use this option.',
}

function SettingsTooltipProvider({ children }: { children: React.ReactNode }) {
	const { LayerScope } = Design
	return (
		<LayerScope>
			<SettingsTooltipLayer>{children}</SettingsTooltipLayer>
		</LayerScope>
	)
}

function SettingsTooltipLayer({ children }: { children: React.ReactNode }) {
	const [visible, setVisible] = useState<BlockedSetting | null>(null)

	return (
		<SettingsTooltipContext.Provider
			value={{
				visible,
				show: setVisible,
				hide: () => setVisible(null),
			}}
		>
			{children}
		</SettingsTooltipContext.Provider>
	)
}

interface FeatureSettingRowProps {
	setting: Feature['settings'][number]
	value: boolean
	disabled: boolean
	disabledTooltip?: BlockedSetting
	onValueChange(value: boolean): void
}

function FeatureSettingRowWithTooltip({
	setting,
	value,
	disabled,
	disabledTooltip,
	onValueChange,
}: FeatureSettingRowProps & { disabledTooltip: BlockedSetting }) {
	const { TableSwitchRow, useTooltip } = Design
	const tooltipContext = useContext(SettingsTooltipContext)
	const target = useRef<View | null>(null)

	if (!tooltipContext)
		throw new Error('Settings tooltip provider is unavailable')

	const tooltip = useMemo(
		() => ({
			label: TooltipLabels[disabledTooltip],
			position: 'top' as const,
			visible: tooltipContext.visible === disabledTooltip,
		}),
		[disabledTooltip, tooltipContext.visible],
	)
	useTooltip(target, tooltip)

	const row = (
		<TableSwitchRow
			label={setting.title}
			subLabel={setting.description}
			icon={<TableRowAssetIcon name={setting.icon} />}
			value={value}
			disabled={disabled}
			onValueChange={onValueChange}
		/>
	)

	return (
		<Pressable
			ref={target}
			onPress={() =>
				requestAnimationFrame(() => tooltipContext.show(disabledTooltip))
			}
			accessible={false}
		>
			<View pointerEvents="none">{row}</View>
		</Pressable>
	)
}

function FeatureSettingRow(props: FeatureSettingRowProps) {
	const { TableSwitchRow } = Design
	const disabledTooltip = props.disabledTooltip

	if (disabledTooltip)
		return (
			<FeatureSettingRowWithTooltip
				{...props}
				disabledTooltip={disabledTooltip}
			/>
		)

	return (
		<TableSwitchRow
			label={props.setting.title}
			subLabel={props.setting.description}
			icon={<TableRowAssetIcon name={props.setting.icon} />}
			value={props.value}
			disabled={props.disabled}
			onValueChange={props.onValueChange}
		/>
	)
}

function SettingsTooltipScrollView({
	children,
}: {
	children: React.ReactNode
}) {
	const tooltipContext = useContext(SettingsTooltipContext)
	return (
		<ScrollView
			contentContainerStyle={{ paddingBottom: 24 }}
			onTouchStart={() => tooltipContext?.hide()}
		>
			{children}
		</ScrollView>
	)
}

export default function FeatureSettingsPage({
	api,
	feature,
}: {
	api: PluginApi<{ jsonStorage: Settings }>
	feature: Feature
}) {
	const { TableRowGroup, Text } = Design
	const readAllPluginInstalled =
		getReadAllNotificationsPluginStatus(api.unscoped.hidden) === true
	const developerModeEnabled = api.unscoped.hidden !== undefined
	const favoritesGuildVisible = useFavoritesGuildVisibility()
	const settings = normalizeSettings(api.jsonStorage.use())
	const [previewSettings, setPreviewSettings] = useState(settings)
	const visibleSettings = feature.settings
	const settingSections: {
		key: string
		preview?: NonNullable<Feature['settings'][number]['preview']>
		settings: Feature['settings']
	}[] = []
	for (const setting of visibleSettings) {
		const key = setting.group ?? setting.key
		const lastSection = settingSections[settingSections.length - 1]
		if (setting.group && lastSection?.key === key) {
			lastSection.settings.push(setting)
		} else {
			settingSections.push({
				key,
				preview: setting.preview,
				settings: [setting],
			})
		}
	}
	const hasSettingPreviews = settingSections.some(section => section.preview)
	const showFeaturePreview = feature.preview && !hasSettingPreviews

	const disabledTooltip = (
		setting: Feature['settings'][number],
	): BlockedSetting | undefined => {
		if (
			setting.key === 'moveFavoritesToYouBar' &&
			favoritesGuildVisible !== true
		)
			return 'favorites'
		if (
			setting.key === 'moveReadAllToYouBar' &&
			(!developerModeEnabled || !readAllPluginInstalled)
		)
			return 'read-all'
		if (
			setting.key === 'moveReadAllToYouBar' &&
			!previewSettings.moveDmsToYouBar
		)
			return 'read-all-dms'
		return undefined
	}
	const settingDisabled = (setting: Feature['settings'][number]) =>
		disabledTooltip(setting) !== undefined

	const updateFeature = async (
		setting: Feature['settings'][number]['key'],
		value: boolean,
	) => {
		const previousValue = previewSettings[setting]
		setPreviewSettings(current => ({
			...current,
			[setting]: value,
		}))
		try {
			await api.jsonStorage.set({ [setting]: value })
			api.plugin.requireReload()
		} catch (error) {
			setPreviewSettings(current => ({
				...current,
				[setting]: previousValue,
			}))
			api.plugin.reportError(error)
		}
	}
	const updateMp4ToGifConfig = async (config: Mp4ToGifConfig) => {
		const previous = previewSettings.mp4ToGifConfig
		setPreviewSettings(current => ({ ...current, mp4ToGifConfig: config }))
		try {
			await api.jsonStorage.set({ mp4ToGifConfig: config })
			api.plugin.requireReload()
		} catch (error) {
			setPreviewSettings(current => ({
				...current,
				mp4ToGifConfig: previous,
			}))
			api.plugin.reportError(error)
		}
	}
	const effectivePreviewSettings = {
		...previewSettings,
		moveFavoritesToYouBar:
			favoritesGuildVisible === true && previewSettings.moveFavoritesToYouBar,
		moveReadAllToYouBar:
			readAllPluginInstalled && previewSettings.moveReadAllToYouBar,
	}
	const featurePreview = showFeaturePreview ? (
		<View style={{ gap: 12, paddingVertical: 16, paddingHorizontal: 8 }}>
			<Text variant="body-sm/semibold" color="text-muted">
				Preview
			</Text>
			<FeaturePreview feature={feature} settings={effectivePreviewSettings} />
		</View>
	) : null
	const featureSettings = hasSettingPreviews ? (
		<View style={{ gap: 8 }}>
			{settingSections.map(section => (
				<Fragment key={section.key}>
					{section.preview ? (
						<FeaturePreview
							feature={feature}
							settingPreview={section.preview}
							settings={effectivePreviewSettings}
						/>
					) : null}
					<TableRowGroup>
						{section.settings.map(setting => (
							<FeatureSettingRow
								key={setting.key}
								value={previewSettings[setting.key]}
								disabled={settingDisabled(setting)}
								setting={setting}
								disabledTooltip={disabledTooltip(setting)}
								onValueChange={value => updateFeature(setting.key, value)}
							/>
						))}
					</TableRowGroup>
				</Fragment>
			))}
		</View>
	) : feature.preview === 'mp4-to-gif' ? (
		<Mp4ToGifSettings
			enabled={previewSettings.mp4ToGifEnabled}
			config={previewSettings.mp4ToGifConfig}
			onEnabledChange={value => updateFeature('mp4ToGifEnabled', value)}
			onConfigChange={updateMp4ToGifConfig}
		/>
	) : (
		<TableRowGroup title="Feature settings">
			{visibleSettings.map(setting => (
				<FeatureSettingRow
					key={setting.key}
					value={previewSettings[setting.key]}
					disabled={settingDisabled(setting)}
					setting={setting}
					disabledTooltip={disabledTooltip(setting)}
					onValueChange={value => updateFeature(setting.key, value)}
				/>
			))}
		</TableRowGroup>
	)

	return (
		<SettingsTooltipProvider>
			<SettingsTooltipScrollView>
				<Page>
					{featurePreview}
					{featureSettings}
				</Page>
			</SettingsTooltipScrollView>
		</SettingsTooltipProvider>
	)
}
