import {
	getModuleWithImportedPath,
	lookupModuleWithImportedPath,
} from '@valenced/discord/utils/modules/finders'
import { onModuleFinishedImporting } from '@valenced/discord/utils/modules/metro/subscriptions'
import { getModuleDependencies } from '@valenced/modules/metro'
import type { ReactionEmoji } from '../types'

type AddCleanup = (cleanup: () => void) => void
type PickerEmoji = {
	id?: string | null
	name?: string
	animated?: boolean
	optionallyDiverseSequence?: string
	surrogates?: string
}
type PickerModule = {
	openEmojiPickerActionSheet(options: {
		channel: unknown
		pickerIntention: number
		onPressEmoji(emoji: PickerEmoji | null): void
	}): void
}
type EmojiConstantsModule = { EmojiIntention: { REACTION: number } }
type SelectedChannelModule = {
	default?: { getChannelId(): string | undefined }
}
type ChannelModule = {
	default?: { getChannel(id: string): unknown }
}

const PICKER_PATH = 'modules/emoji_picker/native/openEmojiPickerActionSheet.tsx'
const PICKER_PARENT_PATHS = new Set([
	'modules/reactions/native/ReactionUtils.tsx',
	'modules/custom_typing_indicator/native/CustomTypingIndicatorEmojiSlots.tsx',
	'modules/user_settings/defs/native/DoubleTapEmojiSetting.tsx',
	'modules/emoji_picker/native/components/EmojiPickerActionSheet.tsx',
])

let pickerModule: PickerModule | undefined

function initializeFromDependencies(moduleId: number) {
	for (const dependencyId of getModuleDependencies(moduleId) ?? []) {
		const exports = __r(dependencyId) as PickerModule | undefined
		if (typeof exports?.openEmojiPickerActionSheet !== 'function') continue
		pickerModule = exports
		return
	}
}

function pickedEmoji(value: PickerEmoji | null): ReactionEmoji | undefined {
	if (!value) return
	const sequence = value.optionallyDiverseSequence ?? value.surrogates
	const id = typeof value.id === 'string' ? value.id : undefined
	const name = typeof value.name === 'string' ? value.name : (sequence ?? '')
	if (!name || (!id && !sequence)) return
	return {
		id,
		name,
		animated: value.animated === true,
		optionallyDiverseSequence: sequence,
	}
}

export function installEmojiPickerInitialization(addCleanup: AddCleanup) {
	addCleanup(
		onModuleFinishedImporting((moduleId, path) => {
			if (PICKER_PARENT_PATHS.has(path)) initializeFromDependencies(moduleId)
		}),
	)

	for (const path of PICKER_PARENT_PATHS) {
		const [, moduleId] = lookupModuleWithImportedPath(path)
		if (moduleId !== undefined) initializeFromDependencies(moduleId)
	}

	addCleanup(
		getModuleWithImportedPath<PickerModule>(PICKER_PATH, module => {
			pickerModule = module
		}),
	)
}

export function openEmojiPicker(onSelect: (emoji: ReactionEmoji) => void) {
	const [picker] = lookupModuleWithImportedPath<PickerModule>(PICKER_PATH)
	pickerModule ??= picker

	const [constants] = lookupModuleWithImportedPath<EmojiConstantsModule>(
		'modules/emojis/EmojiConstants.tsx',
	)
	const [selectedChannel] = lookupModuleWithImportedPath<SelectedChannelModule>(
		'stores/SelectedChannelStore.tsx',
	)
	const [channels] = lookupModuleWithImportedPath<ChannelModule>(
		'stores/ChannelStore.tsx',
	)
	const channelId = selectedChannel?.default?.getChannelId()
	const channel = channelId
		? channels?.default?.getChannel(channelId)
		: undefined

	if (!pickerModule || !constants)
		throw new Error('Discord emoji picker has not been initialized.')
	if (!channel)
		throw new Error('Open a Discord channel before choosing an emoji.')

	pickerModule.openEmojiPickerActionSheet({
		channel,
		pickerIntention: constants.EmojiIntention.REACTION,
		onPressEmoji(value) {
			const emoji = pickedEmoji(value)
			if (emoji) onSelect(emoji)
		},
	})
}
