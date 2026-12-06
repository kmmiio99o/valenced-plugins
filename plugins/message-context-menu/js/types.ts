import type { ComponentType, Context, ReactNode } from 'react'

export interface MessageOrigin {
	x: number
	y: number
}

export interface ActionSheetTransitionContext {
	transitionState: 'visible' | 'exiting' | 'exited'
	close(): void
	onLeave(): void
}

export interface ActionSheetContextModule {
	default: Context<ActionSheetTransitionContext | null>
}

export interface MessageContextMenuProps {
	children: ReactNode
	header?: ReactNode
	origin?: MessageOrigin
	actionSheetTransitionContext: Context<ActionSheetTransitionContext | null>
}

export interface ActionSheetProps {
	children?: ReactNode
	header?: ReactNode
}

export interface ActionSheetModule {
	ActionSheet: ComponentType<ActionSheetProps>
}

export interface ActionSheetStoreModule {
	default: {
		getKey(): string | undefined
	}
}

export interface EmojiReactionRowButtonsModule {
	EmojiReactionRowButton: (...args: unknown[]) => unknown
	EmojiPickerRowButton: (...args: unknown[]) => unknown
}

export interface LongPressSheetModule {
	default: (...args: unknown[]) => unknown
}

export interface ElementProps {
	children?: ReactNode
	[key: string]: unknown
}

export interface DiscordDesignModule {
	BackgroundBlurView: ComponentType<{
		children?: ReactNode
		blurTheme?: string
		style?: object
	}>
	useToken(token: unknown): string
}

export interface DiscordTokensModule {
	default: {
		colors: Record<string, unknown>
		radii: Record<string, number>
		shadows: Record<string, object>
	}
}
