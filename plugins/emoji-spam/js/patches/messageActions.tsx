import TableRowAssetIcon from '@valenced/components/TableRowAssetIcon'
import { Design } from '@valenced/discord/design'
import { getModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { instead } from '@valenced/patcher'
import { lookupGeneratedIconComponent } from '@valenced/utils/discord'
import { openReactionSeriesSheet } from '../components/ReactionSeriesSheet'
import { createReactionEntries } from '../reactions'
import { readSettings } from '../types'
import type { PluginApi } from '@valenced/plugins/types'
import type { PluginOptions, Settings } from '../types'

type AddCleanup = (cleanup: () => void) => void
type ReportError = (error: unknown) => void
type JsonStorage = PluginApi<PluginOptions>['jsonStorage']
type MessageContext = {
	message?: { id?: string; channel_id?: string }
	channel?: { id?: string }
}
type SheetModule = { default: (...args: unknown[]) => unknown }
type ElementLike = { type?: unknown; props?: Record<string, unknown> }

const LONG_PRESS_SHEET_PATH =
	'modules/messages/native/long_press/LongPressMessageActionSheet.tsx'
let currentSettings: Settings = readSettings(undefined)

function findNode(
	root: unknown,
	predicate: (node: ElementLike) => boolean,
): ElementLike | undefined {
	if (!root || typeof root !== 'object') return
	if (Array.isArray(root)) {
		for (const item of root) {
			const found = findNode(item, predicate)
			if (found) return found
		}
		return
	}
	const node = root as ElementLike
	if (predicate(node)) return node
	return findNode(node.props?.children, predicate)
}

function addReactionRows(
	root: unknown,
	context: MessageContext,
	reportError: ReportError,
) {
	const messageId = context.message?.id
	const channelId = context.channel?.id ?? context.message?.channel_id
	if (!messageId || !channelId) return
	const entries = createReactionEntries(currentSettings)
	if (!entries.length) return
	const EmojiAngryFaceWithHornsIcon = lookupGeneratedIconComponent(
		'EmojiAngryFaceWithHornsIcon',
	)
	if (!EmojiAngryFaceWithHornsIcon)
		throw new Error('Discord EmojiAngryFaceWithHornsIcon is unavailable.')
	const group = findNode(
		root,
		node => node.type === Design.ActionSheetRow.Group,
	)
	if (!group?.props) return

	const oldChildren = group.props.children
	const rows = Array.isArray(oldChildren)
		? oldChildren
		: oldChildren == null
			? []
			: [oldChildren]
	group.props.children = [
		...rows,
		<Design.ActionSheetRow
			key="emoji-spam"
			label="Emoji Spam"
			subLabel="Choose a reaction series or spell a word."
			icon={<TableRowAssetIcon IconComponent={EmojiAngryFaceWithHornsIcon} />}
			onPress={() =>
				openReactionSeriesSheet(entries, channelId, messageId, reportError)
			}
		/>,
	]
}

export async function installMessageActions(
	addCleanup: AddCleanup,
	jsonStorage: JsonStorage,
	reportError: ReportError,
) {
	currentSettings = readSettings(await jsonStorage.get())
	addCleanup(
		jsonStorage.subscribe(value => {
			currentSettings = readSettings(value)
		}),
	)
	addCleanup(
		getModuleWithImportedPath<SheetModule>(LONG_PRESS_SHEET_PATH, module => {
			addCleanup(
				instead(
					module as Record<'default', SheetModule['default']>,
					'default',
					function (args, original) {
						const result = Reflect.apply(original, this, args)
						try {
							addReactionRows(result, args[0] as MessageContext, reportError)
						} catch (error) {
							reportError(error)
						}
						return result
					},
				),
			)
		}),
	)
}
