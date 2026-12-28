import { Tokens } from '@valenced/discord/common/tokens'
import { getModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { getModules } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { afterJSX, beforeJSX } from '@valenced/react/jsx-runtime'
import { cloneElement, createElement, Fragment } from 'react'
import { View } from 'react-native'
import { findComponent } from './componentFinder'
import { MovedGuildButton } from './movedGuildButton'
import { openDiscordSettings, SettingsShortcutButton } from './settingsShortcut'
import type { Settings } from '../settings/types'

type NotificationButtonProps = {
	hasNameplate?: boolean
	suppressZaveqoControls?: boolean
}

export interface AvatarSizesModule {
	AvatarSizes: { NORMAL: string }
	AVATAR_SIZE_MAP: Record<string, number>
}

// Condensed reason that renders the plain rounded background, without the
// quest bar radius animation.
export const SHRUNK_CONDENSED_REASON = 'shrunk'

const QUEST_DOCK_CONTEXT_PATH =
	'modules/quests/native/QuestDock/QuestDockExternalCoordinationContext.tsx'

interface SharedValueLike {
	get(): unknown
}

interface QuestDockContextHolder {
	questDockOffset?: SharedValueLike
}

interface QuestDockContextModule {
	QuestDockExternalCoordinationContext: {
		_currentValue?: QuestDockContextHolder | null
		_currentValue2?: QuestDockContextHolder | null
	}
}

interface ReanimatedModule {
	makeMutable: (value: unknown) => SharedValueLike
	useSharedValue: unknown
}

/**
 * Replaces the quest dock context default offset with a real shared value.
 * The default is a fake shared value that throws on read, and the condensed
 * YouBar background reads it outside the quest dock provider.
 */
export function patchQuestDockDefaultOffset(
	reportError: (error: unknown) => void,
) {
	const cleanups: (() => void)[] = []

	cleanups.push(
		getModules(
			withProps<ReanimatedModule>('makeMutable', 'useSharedValue'),
			reanimated => {
				const createOffset = reanimated.makeMutable
				if (typeof createOffset !== 'function') return
				cleanups.push(
					getModuleWithImportedPath<QuestDockContextModule>(
						QUEST_DOCK_CONTEXT_PATH,
						module => {
							const context = module.QuestDockExternalCoordinationContext
							if (!context) {
								reportError(new Error('Quest dock context is unavailable.'))
								return
							}
							let found = false
							for (const holder of [
								context._currentValue,
								context._currentValue2,
							]) {
								if (!holder) continue
								found = true
								const offset = holder.questDockOffset
								if (!offset) continue
								try {
									offset.get()
								} catch {
									holder.questDockOffset = createOffset(0)
								}
							}
							if (!found)
								reportError(
									new Error('Quest dock context default is unavailable.'),
								)
						},
					),
				)
			},
		),
	)

	return () => cleanups.forEach(cleanup => cleanup())
}

function patchShrinkAvatarPill() {
	const cleanups: (() => void)[] = []
	let condensedAvatarSize: number | undefined

	cleanups.push(
		getModuleWithImportedPath<AvatarSizesModule>(
			'design/void/native.tsx',
			module => {
				condensedAvatarSize = module.AVATAR_SIZE_MAP[module.AvatarSizes.NORMAL]
			},
		),
	)

	cleanups.push(
		findComponent('YouBarUser', component => {
			cleanups.push(
				beforeJSX(component, ([element, props, key]) => {
					if (props.suppressZaveqoShrink) return [element, props, key]
					if (!props.isCondensed) props.isCondensed = true
					return [element, props, key]
				}),
			)
		}),
	)

	cleanups.push(
		findComponent('YouBarBackground', component => {
			cleanups.push(
				beforeJSX(component, ([element, props, key]) => {
					if (props.suppressZaveqoShrink) return [element, props, key]
					if (props.condensedReason == null)
						props.condensedReason = SHRUNK_CONDENSED_REASON
					return [element, props, key]
				}),
			)
		}),
	)

	cleanups.push(
		findComponent('YouBarNameplate', component => {
			cleanups.push(
				beforeJSX(component, ([element, props, key]) => {
					if (condensedAvatarSize != null)
						props.avatarSize = condensedAvatarSize
					return [element, props, key]
				}),
			)
		}),
	)

	return () => cleanups.forEach(cleanup => cleanup())
}

export function patchYouBar(
	settings: Settings,
	reportError: (error: unknown) => void,
) {
	const cleanups: (() => void)[] = []

	cleanups.push(
		findComponent('YouBarNotificationsButton', component => {
			cleanups.push(
				afterJSX(component, element => {
					const props = element.props as NotificationButtonProps
					if (props.suppressZaveqoControls) return element

					const controls = []
					if (settings.moveFavoritesToYouBar)
						controls.push(
							createElement(MovedGuildButton, {
								key: 'favorites',
								kind: 'favorites',
								hasNameplate: props.hasNameplate,
								reportError,
								readAllMenuEnabled: settings.moveReadAllToYouBar,
							}),
						)
					if (settings.moveDmsToYouBar)
						controls.push(
							createElement(MovedGuildButton, {
								key: 'dms',
								kind: 'dms',
								hasNameplate: props.hasNameplate,
								reportError,
								readAllMenuEnabled: settings.moveReadAllToYouBar,
							}),
						)
					controls.push(cloneElement(element, { key: 'notifications' }))
					if (settings.youBarSettingsShortcut)
						controls.push(
							createElement(SettingsShortcutButton, {
								key: 'settings',
								hasNameplate: props.hasNameplate,
								onPress: () => {
									try {
										openDiscordSettings()
									} catch (error) {
										reportError(error)
									}
								},
							}),
						)

					return createElement(
						Fragment,
						null,
						createElement(
							View,
							{
								style: {
									flexDirection: 'row',
									alignItems: 'center',
									gap: Tokens.default.space.PX_4,
								},
							},
							...controls,
						),
					)
				}),
			)
		}),
	)

	if (settings.shrinkYouBarAvatar) cleanups.push(patchShrinkAvatarPill())

	return () => cleanups.forEach(cleanup => cleanup())
}
