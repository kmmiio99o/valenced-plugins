export interface ReactionEmoji {
	id?: string
	name: string
	animated?: boolean
	optionallyDiverseSequence?: string
}

export interface ReactionSeries {
	id: string
	name: string
	emojis: ReactionEmoji[]
	burst: boolean
}

export interface Settings {
	series: ReactionSeries[]
	words: string
}

export interface PluginOptions {
	jsonStorage: Settings
}

function unicode(name: string, value: string): ReactionEmoji {
	return { name, optionallyDiverseSequence: value }
}

export const DEFAULT_SETTINGS: Settings = {
	series: [
		{
			id: 'fire',
			name: 'Fire',
			emojis: [
				unicode('fire', '🔥'),
				unicode('skull', '💀'),
				unicode('sob', '😭'),
			],
			burst: false,
		},
		{
			id: 'hype',
			name: 'Hype',
			emojis: [
				unicode('fire', '🔥'),
				unicode('100', '💯'),
				unicode('rocket', '🚀'),
				unicode('raised_hands', '🙌'),
			],
			burst: false,
		},
		{
			id: 'sad',
			name: 'Sad',
			emojis: [
				unicode('sob', '😭'),
				unicode('broken_heart', '💔'),
				unicode('wilted_flower', '🥀'),
			],
			burst: false,
		},
		{
			id: 'clown',
			name: 'Clown',
			emojis: [
				unicode('clown', '🤡'),
				unicode('circus_tent', '🎪'),
				unicode('balloon', '🎈'),
			],
			burst: false,
		},
	],
	words: 'W, L, OK, YES, NO',
}

function isObject(value: unknown): value is Record<string, unknown> {
	return value != null && typeof value === 'object' && !Array.isArray(value)
}

function readEmoji(value: unknown): ReactionEmoji | undefined {
	if (!isObject(value)) return
	const id = typeof value.id === 'string' ? value.id : undefined
	const sequence =
		typeof value.optionallyDiverseSequence === 'string'
			? value.optionallyDiverseSequence
			: typeof value.surrogates === 'string'
				? value.surrogates
				: undefined
	const name = typeof value.name === 'string' ? value.name : (sequence ?? '')
	if (!name || (!id && !sequence)) return
	return {
		id,
		name,
		animated: value.animated === true,
		optionallyDiverseSequence: sequence,
	}
}

export function readSettings(value: unknown): Settings {
	if (!isObject(value)) return DEFAULT_SETTINGS
	const series = Array.isArray(value.series)
		? value.series.flatMap((item, index) => {
				if (!isObject(item)) return []
				const emojis = Array.isArray(item.emojis)
					? item.emojis.flatMap(emoji => {
							const parsed = readEmoji(emoji)
							return parsed ? [parsed] : []
						})
					: []
				return [
					{
						id: typeof item.id === 'string' ? item.id : `series-${index + 1}`,
						name: typeof item.name === 'string' ? item.name : '',
						emojis: emojis.slice(0, 5),
						burst: item.burst === true,
					},
				]
			})
		: DEFAULT_SETTINGS.series
	return {
		series,
		words:
			typeof value.words === 'string' ? value.words : DEFAULT_SETTINGS.words,
	}
}

export function emojiKey(emoji: ReactionEmoji) {
	return emoji.id
		? `custom:${emoji.id}`
		: (emoji.optionallyDiverseSequence ?? emoji.name)
}
