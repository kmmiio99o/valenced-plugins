import { getAssetIdByName } from '@valenced/assets'
import Page from '@valenced/components/Page'
import TableRowAssetIcon from '@valenced/components/TableRowAssetIcon'
import { Design } from '@valenced/discord/design'
import { ScrollView } from 'react-native'
import { DEFAULT_SETTINGS, emojiKey, readSettings } from '../types'
import { openEmojiPicker } from './emojiPicker'
import ReactionSeriesSettings from './ReactionSeriesSettings'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import type { ReactionSeries, Settings } from '../types'

type Props = ComponentProps<PluginSettingsComponent<{ jsonStorage: Settings }>>

export default function SettingsPage({ api }: Props) {
	const { Button, TableRow, TableRowGroup, Text } = Design
	const settings = readSettings(api.jsonStorage.use() ?? DEFAULT_SETTINGS)
	const CirclePlusIcon = getAssetIdByName('CirclePlusIcon')!

	const save = (value: Partial<Settings>) =>
		api.jsonStorage.set(value).catch(error => api.plugin.reportError(error))
	const updateSeries = (
		id: string,
		update: (series: ReactionSeries) => ReactionSeries,
	) =>
		save({
			series: settings.series.map(series =>
				series.id === id ? update(series) : series,
			),
		})

	const addEmoji = (series: ReactionSeries) => {
		if (series.emojis.length >= 5) return
		try {
			openEmojiPicker(emoji => {
				if (
					series.emojis.some(existing => emojiKey(existing) === emojiKey(emoji))
				)
					return
				updateSeries(series.id, current => ({
					...current,
					emojis: [...current.emojis, emoji],
				}))
			})
		} catch (error) {
			api.plugin.reportError(error)
		}
	}

	const addSeries = () =>
		save({
			series: [
				...settings.series,
				{
					id: `series-${Date.now().toString(36)}`,
					name: `Reaction series ${settings.series.length + 1}`,
					emojis: [],
					burst: false,
				},
			],
		})

	return (
		<ScrollView>
			<Page>
				<Text variant="heading-md/semibold">Reaction series</Text>
				<Text variant="body-sm/normal">
					Long-press a message to add each configured reaction in order. Each
					series supports up to five emojis.
				</Text>
				{settings.series.map((series, index) => (
					<ReactionSeriesSettings
						key={series.id}
						series={series}
						index={index}
						onUpdate={update => updateSeries(series.id, update)}
						onAddEmoji={() => addEmoji(series)}
						onRemove={() =>
							save({
								series: settings.series.filter(item => item.id !== series.id),
							})
						}
					/>
				))}
				<Button
					text="Add reaction series"
					icon={CirclePlusIcon}
					onPress={addSeries}
				/>
				<TableRowGroup
					title="Spell words"
					description="Comma-separated words. Prefix a word with ! to use super reactions."
					hasIcons
				>
					<TableRow
						icon={<TableRowAssetIcon name="TextIcon" />}
						label={
							<Design.TextInput
								value={settings.words}
								onChange={words => save({ words })}
								placeholder="W, L, OK"
							/>
						}
					/>
				</TableRowGroup>
			</Page>
		</ScrollView>
	)
}
