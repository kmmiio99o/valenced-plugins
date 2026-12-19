import TableRowAssetIcon from '@valenced/components/TableRowAssetIcon'
import { Design } from '@valenced/discord/design'
import EmojiRow from './EmojiRow'
import { openConfirmAction } from './openConfirmAction'
import type { ReactionEmoji, ReactionSeries } from '../types'

export default function ReactionSeriesSettings({
	series,
	index,
	onUpdate,
	onAddEmoji,
	onRemove,
}: {
	series: ReactionSeries
	index: number
	onUpdate(update: (series: ReactionSeries) => ReactionSeries): void
	onAddEmoji(): void
	onRemove(): void
}) {
	const { TableRow, TableRowGroup, TableSwitchRow, TextInput } = Design

	const updateEmoji = (update: (emojis: ReactionEmoji[]) => ReactionEmoji[]) =>
		onUpdate(current => ({ ...current, emojis: update(current.emojis) }))

	const moveEmoji = (emojiIndex: number, direction: -1 | 1) => {
		const destination = emojiIndex + direction
		if (destination < 0 || destination >= series.emojis.length) return
		updateEmoji(emojis => {
			const next = [...emojis]
			;[next[emojiIndex], next[destination]] = [
				next[destination],
				next[emojiIndex],
			]
			return next
		})
	}

	const confirmRemove = () => {
		openConfirmAction({
			key: `EMOJI_SPAM_REMOVE_SERIES_${series.id}`,
			title: 'Remove reaction series?',
			content: `Are you sure you want to remove "${series.name || `Reaction series ${index + 1}`}"?`,
			confirmLabel: 'Remove',
			onConfirm: onRemove,
		})
	}

	return (
		<TableRowGroup
			title={series.name || `Reaction series ${index + 1}`}
			hasIcons
		>
			<TableRow
				label={
					<TextInput
						value={series.name}
						onChange={name => onUpdate(current => ({ ...current, name }))}
						placeholder="Series name"
					/>
				}
			/>
			{series.emojis.map((emoji, emojiIndex) => (
				<EmojiRow
					key={`${emoji.id ?? emoji.optionallyDiverseSequence}-${emojiIndex}`}
					emoji={emoji}
					index={emojiIndex}
					count={series.emojis.length}
					seriesId={series.id}
					onMove={direction => moveEmoji(emojiIndex, direction)}
					onRemove={() =>
						updateEmoji(emojis =>
							emojis.filter((_, currentIndex) => currentIndex !== emojiIndex),
						)
					}
				/>
			))}
			<TableRow
				label={`Add emoji (${series.emojis.length}/5)`}
				subLabel="Choose from Discord's emoji picker."
				icon={<TableRowAssetIcon name="EmojiAngryFaceWithHornsIcon" />}
				disabled={series.emojis.length >= 5}
				onPress={onAddEmoji}
			/>
			<TableSwitchRow
				label="Super reactions"
				subLabel="Use burst reactions for this series."
				value={series.burst}
				onValueChange={burst => onUpdate(current => ({ ...current, burst }))}
			/>
			<TableRow
				label="Remove series"
				variant="danger"
				icon={<TableRowAssetIcon name="TrashIcon" />}
				onPress={confirmRemove}
			/>
		</TableRowGroup>
	)
}
