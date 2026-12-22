import { onFluxEventDispatched } from '@valenced/discord/flux'
import { getModules } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { afterJSX } from '@valenced/react/jsx-runtime'
import ListenButton, { activityFromProps } from './ListenButton'
import {
	noteSpotifyActions,
	onPresenceUpdates,
	resetSpotifyListening,
} from './listen'
import { patchSpotifyMenu } from './menu'
import type { ComponentType } from 'react'
import type { Settings } from '../../settings/types'

/**
 * Ported and adapted from MarkLong0467/EskimoPlugins' Spotify Tools (GPL-3.0).
 */
export function patchSpotifyTools(settings: Settings): () => void {
	const cleanups: (() => void)[] = []

	if (settings.spotifyListenAlong) {
		for (const name of ['SpotifyPlayButton', 'PlayOnSpotifyButton']) {
			cleanups.push(
				getModules(
					withProps(name),
					module => {
						const component = (module as Record<string, unknown>)[name]
						if (!component) return
						cleanups.push(
							afterJSX(component as ComponentType<any>, element => {
								const activity = activityFromProps(element.props)
								return activity ? (
									<ListenButton button={element} activity={activity} />
								) : (
									element
								)
							}),
						)
					},
					{ max: 1, returnNamespace: true },
				),
			)
		}

		cleanups.push(getModules(withProps('play', 'sync'), noteSpotifyActions))
		cleanups.push(onFluxEventDispatched('PRESENCE_UPDATES', onPresenceUpdates))
		cleanups.push(resetSpotifyListening)
	}

	if (
		settings.spotifySendInvite ||
		settings.spotifySendSongLink ||
		settings.spotifySendAlbumLink
	)
		cleanups.push(patchSpotifyMenu(settings))

	return () => cleanups.forEach(cleanup => cleanup())
}
