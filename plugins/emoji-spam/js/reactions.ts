import { lookupModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { onModuleFinishedImporting } from '@valenced/discord/utils/modules/metro/subscriptions'
import { getModuleDependencies } from '@valenced/modules/metro'
import { emojiKey } from './types'
import type { ReactionEmoji, Settings } from './types'

const busyMessages = new Set<string>()
const REACTION_PARENT_PATHS = new Set([
	'modules/action_sheet/native/components/EmojiRow.tsx',
	'modules/reactions/native/ReactionUtils.tsx',
])

type ReactionUtilsModule = {
	toReactionEmoji(emoji: {
		id: string | null
		name: string
		animated: boolean
		optionallyDiverseSequence?: string
	}): unknown
}

type ReactionActionModule = {
	ReactionLocations: { MESSAGE: unknown }
	addReaction(
		channelId: string,
		messageId: string,
		emoji: unknown,
		location: unknown,
		options: { burst: boolean },
	): Promise<unknown> | unknown
}

let reactionActions: ReactionActionModule | undefined
let reactionUtils: ReactionUtilsModule | undefined

function initializeReactionDependencies(moduleId: number) {
	for (const dependencyId of getModuleDependencies(moduleId) ?? []) {
		const exports = __r(dependencyId) as
			| Partial<ReactionActionModule & ReactionUtilsModule>
			| undefined
		if (
			!reactionActions &&
			typeof exports?.addReaction === 'function' &&
			typeof exports.ReactionLocations?.MESSAGE === 'string'
		)
			reactionActions = exports as ReactionActionModule
		if (!reactionUtils && typeof exports?.toReactionEmoji === 'function')
			reactionUtils = exports as ReactionUtilsModule
	}
}

export function installReactionInitialization(
	addCleanup: (cleanup: () => void) => void,
) {
	addCleanup(
		onModuleFinishedImporting((moduleId, path) => {
			if (REACTION_PARENT_PATHS.has(path))
				initializeReactionDependencies(moduleId)
		}),
	)
	for (const path of REACTION_PARENT_PATHS) {
		const [, moduleId] = lookupModuleWithImportedPath(path)
		if (moduleId !== undefined) initializeReactionDependencies(moduleId)
	}
	addCleanup(() => {
		reactionActions = undefined
		reactionUtils = undefined
	})
}

export interface ReactionEntry {
	id: string
	label: string
	emojis: ReactionEmoji[]
	burst: boolean
	kind: 'series' | 'word'
}

const LOOKALIKES: Partial<Record<string, string[]>> = {
	A: ['🅰️'],
	B: ['🅱️'],
	C: ['©️'],
	E: ['📧'],
	H: ['♓'],
	I: ['ℹ️'],
	M: ['Ⓜ️', '♏'],
	N: ['♑'],
	O: ['🅾️', '⭕'],
	P: ['🅿️'],
	R: ['®️'],
	S: ['💲'],
	T: ['✝️'],
	U: ['⛎'],
	V: ['♈'],
	X: ['❌', '✖️'],
	Z: ['💤'],
	'!': ['❗', '❕', '‼️'],
	'?': ['❓', '❔', '⁉️'],
	'#': ['#️⃣'],
	'*': ['*️⃣'],
	'+': ['➕'],
	'-': ['➖'],
}

function uniqueEmojis(emojis: ReactionEmoji[]) {
	const unique: ReactionEmoji[] = []
	const keys = new Set<string>()
	for (const emoji of emojis) {
		const key = emojiKey(emoji)
		if (!keys.has(key)) {
			keys.add(key)
			unique.push(emoji)
		}
	}
	return unique
}

function spell(word: string): ReactionEmoji[] | undefined {
	const used = new Set<string>()
	const result: ReactionEmoji[] = []
	for (const character of word.toUpperCase()) {
		if (/\s/.test(character)) continue
		const code = character.codePointAt(0)!
		const own =
			code >= 65 && code <= 90
				? [String.fromCodePoint(0x1f1e6 + code - 65)]
				: code >= 48 && code <= 57
					? [`${character}️⃣`]
					: []
		const options = [...own, ...(LOOKALIKES[character] ?? [])]
		const choice = options.find(option => !used.has(option))
		if (!choice) return
		used.add(choice)
		result.push({
			name: choice,
			optionallyDiverseSequence: choice,
		})
	}
	return result.length ? result : undefined
}

export function createReactionEntries(settings: Settings): ReactionEntry[] {
	const seriesEntries = settings.series
		.filter(series => series.emojis.length > 0)
		.map(series => ({
			id: series.id,
			label: `${series.burst ? 'Super ' : ''}${series.name || 'Reaction series'}`,
			emojis: uniqueEmojis(series.emojis),
			burst: series.burst,
			kind: 'series' as const,
		}))
	const wordEntries = settings.words.split(',').flatMap((rawWord, index) => {
		const burst = rawWord.trim().startsWith('!')
		const word = rawWord.trim().replace(/^!/, '').trim()
		const emojis = spell(word)
		return emojis
			? [
					{
						id: `word-${index}-${word}`,
						label: `${burst ? 'Super ' : ''}Spell ${word.toUpperCase()}`,
						emojis,
						burst,
						kind: 'word' as const,
					},
				]
			: []
	})
	return [...seriesEntries, ...wordEntries]
}

export async function reactToMessage(
	channelId: string,
	messageId: string,
	entry: ReactionEntry,
) {
	const key = `${channelId}:${messageId}`
	if (busyMessages.has(key))
		throw new Error('Already reacting to this message.')
	busyMessages.add(key)
	try {
		const actions = reactionActions
		const utils = reactionUtils
		if (!actions)
			throw new Error('Discord add-reaction actions are unavailable.')
		if (!utils)
			throw new Error('Discord reaction emoji utilities are unavailable.')

		const emojis = uniqueEmojis(entry.emojis)
		const results = await Promise.allSettled(
			emojis.map(emoji =>
				actions.addReaction(
					channelId,
					messageId,
					utils.toReactionEmoji({
						id: emoji.id ?? null,
						name: emoji.name,
						animated: emoji.animated === true,
						optionallyDiverseSequence: emoji.optionallyDiverseSequence,
					}),
					actions.ReactionLocations.MESSAGE,
					{ burst: entry.burst },
				),
			),
		)
		const failure = results.find(result => result.status === 'rejected')
		if (failure?.status === 'rejected') throw failure.reason
	} finally {
		busyMessages.delete(key)
	}
}
