import Page from '@valenced/components/Page'
import TableRowAssetIcon from '@valenced/components/TableRowAssetIcon'
import { Design } from '@valenced/discord/design'
import { Fragment, useState } from 'react'
import { ScrollView, View } from 'react-native'
import FeaturePreview from './FeaturePreview'
import { DefaultSettings, getReadAllNotificationsPluginStatus } from './types'
import type { PluginApi } from '@valenced/plugins/types'
import type { Feature } from './featureCatalog'
import type { Settings } from './types'

export default function FeatureSettingsPage({
	api,
	feature,
}: {
	api: PluginApi<{ jsonStorage: Settings }>
	feature: Feature
}) {
	const { TableRowGroup, TableSwitchRow, Text } = Design
	const readAllPluginInstalled =
		getReadAllNotificationsPluginStatus(api.unscoped.hidden) === true
	const settings = { ...DefaultSettings, ...api.jsonStorage.use() }
	const [previewSettings, setPreviewSettings] = useState(settings)
	const visibleSettings = feature.settings.filter(
		setting => setting.key !== 'moveReadAllToYouBar' || readAllPluginInstalled,
	)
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

	const updateFeature = async (setting: keyof Settings, value: boolean) => {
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

	return (
		<ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
			<Page>
				{showFeaturePreview && (
					<View style={{ gap: 12, padding: 16 }}>
						<Text variant="text-sm/semibold" color="text-muted">
							Preview
						</Text>
						<FeaturePreview
							feature={feature}
							settings={{
								...previewSettings,
								moveReadAllToYouBar:
									readAllPluginInstalled && previewSettings.moveReadAllToYouBar,
							}}
						/>
					</View>
				)}
				{hasSettingPreviews ? (
					<View style={{ gap: 8 }}>
						{settingSections.map(section => (
							<Fragment key={section.key}>
								{section.preview ? (
									<FeaturePreview
										feature={feature}
										settingPreview={section.preview}
										settings={previewSettings}
									/>
								) : null}
								<TableRowGroup>
									{section.settings.map(setting => (
										<TableSwitchRow
											key={setting.key}
											label={setting.title}
											subLabel={setting.description}
											icon={<TableRowAssetIcon name={setting.icon} />}
											value={previewSettings[setting.key]}
											disabled={
												setting.key === 'moveReadAllToYouBar' &&
												!previewSettings.moveDmsToYouBar
											}
											onValueChange={value => updateFeature(setting.key, value)}
										/>
									))}
								</TableRowGroup>
							</Fragment>
						))}
					</View>
				) : (
					<TableRowGroup title="Feature settings">
						{visibleSettings.map(setting => (
							<TableSwitchRow
								key={setting.key}
								label={setting.title}
								subLabel={setting.description}
								icon={<TableRowAssetIcon name={setting.icon} />}
								value={previewSettings[setting.key]}
								disabled={
									setting.key === 'moveReadAllToYouBar' &&
									!previewSettings.moveDmsToYouBar
								}
								onValueChange={value => updateFeature(setting.key, value)}
							/>
						))}
					</TableRowGroup>
				)}
			</Page>
		</ScrollView>
	)
}
