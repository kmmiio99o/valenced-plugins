import { lookupModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import type { ComponentType } from 'react'
import type { ImageStyle, TextStyle, ViewStyle } from 'react-native'
import type { ReactionEmoji } from '../types'

type DiscordEmojiProps = {
	name: string
	src?: string
	style?: ViewStyle
	textEmojiStyle?: TextStyle
	fastImageStyle?: ImageStyle
}
type DiscordEmojiModule = { default: ComponentType<DiscordEmojiProps> }

export default function EmojiPreview({ emoji }: { emoji: ReactionEmoji }) {
	const [Emoji] = lookupModuleWithImportedPath<DiscordEmojiModule>(
		'modules/emojis/native/Emoji.tsx',
	)
	if (!Emoji) throw new Error('Discord emoji renderer is not initialized.')

	const src = emoji.id
		? `https://cdn.discordapp.com/emojis/${emoji.id}.${emoji.animated ? 'gif' : 'png'}?size=48`
		: undefined

	return (
		<Emoji.default
			name={
				emoji.id ? emoji.name : (emoji.optionallyDiverseSequence ?? emoji.name)
			}
			src={src}
			style={{ width: 24, height: 24 }}
			textEmojiStyle={{ fontSize: 22, lineHeight: 24 }}
			fastImageStyle={{ width: 24, height: 24 }}
		/>
	)
}
