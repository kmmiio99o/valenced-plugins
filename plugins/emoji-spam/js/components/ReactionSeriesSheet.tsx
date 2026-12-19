import TableRowAssetIcon from '@valenced/components/TableRowAssetIcon'
import { ActionSheetActionCreators } from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'
import { BottomSheet as Gorhom } from '@valenced/externals/gorhom'
import { reactToMessage } from '../reactions'
import EmojiPreview from '../ui/EmojiPreview'
import type { ReactionEntry } from '../reactions'

type ReportError = (error: unknown) => void

function ReactionSeriesSheet({
	entries,
	channelId,
	messageId,
	reportError,
}: {
	entries: ReactionEntry[]
	channelId: string
	messageId: string
	reportError: ReportError
}) {
	const { ActionSheet, ActionSheetRow, BottomSheetTitleHeader } = Design
	const { BottomSheetScrollView } = Gorhom

	return (
		<ActionSheet
			scrollable
			header={
				<BottomSheetTitleHeader
					title="Emoji Spam"
					subtitle="Choose a reaction series or spell a word."
				/>
			}
		>
			<BottomSheetScrollView>
				<ActionSheetRow.Group>
					{entries.map(entry => (
						<ActionSheetRow
							key={entry.id}
							label={entry.label}
							subLabel={entry.emojis
								.map(
									emoji => emoji.optionallyDiverseSequence ?? `:${emoji.name}:`,
								)
								.join(' ')}
							icon={
								entry.kind === 'word' ? (
									<TableRowAssetIcon name="TextIcon" />
								) : (
									<EmojiPreview emoji={entry.emojis[0]!} />
								)
							}
							onPress={() => {
								ActionSheetActionCreators.hideActionSheet()
								void reactToMessage(channelId, messageId, entry).catch(
									reportError,
								)
							}}
						/>
					))}
				</ActionSheetRow.Group>
			</BottomSheetScrollView>
		</ActionSheet>
	)
}

export function openReactionSeriesSheet(
	entries: ReactionEntry[],
	channelId: string,
	messageId: string,
	reportError: ReportError,
) {
	ActionSheetActionCreators.openLazy(
		Promise.resolve({
			default: () => (
				<ReactionSeriesSheet
					entries={entries}
					channelId={channelId}
					messageId={messageId}
					reportError={reportError}
				/>
			),
		}),
		'emoji-spam-reaction-series',
		{},
		'stack',
	)
}
