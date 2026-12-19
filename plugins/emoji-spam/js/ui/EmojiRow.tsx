import { getAssetIdByName } from '@valenced/assets'
import { Design } from '@valenced/discord/design'
import { emojiKey } from '../types'
import EmojiPreview from './EmojiPreview'
import { openConfirmAction } from './openConfirmAction'
import type { ReactionEmoji } from '../types'

export default function EmojiRow({
	emoji,
	index,
	count,
	seriesId,
	onMove,
	onRemove,
}: {
	emoji: ReactionEmoji
	index: number
	count: number
	seriesId: string
	onMove(direction: -1 | 1): void
	onRemove(): void
}) {
	const { IconButton, Stack, TableRow } = Design
	const ArrowSmallUpIcon = getAssetIdByName('ArrowSmallUpIcon')
	const ArrowSmallDownIcon = getAssetIdByName('ArrowSmallDownIcon')
	const TrashIcon = getAssetIdByName('TrashIcon')
	if (!ArrowSmallUpIcon || !ArrowSmallDownIcon || !TrashIcon)
		throw new Error(
			'Required Discord emoji-spam control icons are unavailable.',
		)

	return (
		<TableRow
			label=""
			icon={<EmojiPreview emoji={emoji} />}
			trailing={
				<Stack direction="horizontal" spacing={8}>
					<IconButton
						icon={ArrowSmallUpIcon}
						accessibilityLabel="Move emoji up"
						size="sm"
						variant="secondary"
						disabled={index === 0}
						onPress={() => onMove(-1)}
					/>
					<IconButton
						icon={ArrowSmallDownIcon}
						accessibilityLabel="Move emoji down"
						size="sm"
						variant="secondary"
						disabled={index === count - 1}
						onPress={() => onMove(1)}
					/>
					<IconButton
						icon={TrashIcon}
						accessibilityLabel={`Remove ${emojiKey(emoji)}`}
						size="sm"
						variant="destructive"
						onPress={() =>
							openConfirmAction({
								key: `EMOJI_SPAM_REMOVE_EMOJI_${seriesId}_${index}`,
								title: 'Remove emoji?',
								content:
									'Are you sure you want to remove this emoji from the series?',
								confirmLabel: 'Remove',
								onConfirm: onRemove,
							})
						}
					/>
				</Stack>
			}
		/>
	)
}
