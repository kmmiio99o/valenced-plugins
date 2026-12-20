import { Tokens } from '@valenced/discord/common/tokens'
import { afterJSX } from '@valenced/react/jsx-runtime'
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

export function patchYouBar(
	settings: Settings,
	reportError: (error: unknown) => void,
) {
	return findComponent('YouBarNotificationsButton', component =>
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
}
