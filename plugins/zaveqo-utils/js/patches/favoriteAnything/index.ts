import { getModules } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { after, before } from '@valenced/patcher'
import { useReRender } from '@valenced/utils/react'
import { useEffect, useMemo } from 'react'
import { findComponent } from '../componentFinder'
import { createAttachmentUrlRefresher } from './attachmentUrls'
import {
	FavoriteExtensions,
	mediaUrlFromSource,
	normalizeFavorite,
	selectedExtension,
} from './media'
import type { AttachmentUrlRefresher } from './attachmentUrls'
import type { FavoriteGIF, MediaSource } from './media'

type FavoriteActions = {
	addFavoriteGIF(data: FavoriteGIF, ...args: unknown[]): unknown
}
type FavoriteButtonProps = { source?: MediaSource; [key: string]: unknown }
type FavoritesResult = {
	favorites?: FavoriteGIF[]
	favoritesCategory?: {
		src?: string | null
		format?: number | null
		[key: string]: unknown
	}
	[key: string]: unknown
}
type FavoriteHooks = {
	useFavoriteGIFsMobile(...args: unknown[]): FavoritesResult
}

export function patchFavoriteAnything(
	reportError: (error: unknown) => void,
): () => void {
	const enabledExtensions = new Set(FavoriteExtensions)
	enabledExtensions.delete('.webm')
	const cleanups: (() => void)[] = []
	const patchedActions = new WeakSet<object>()
	const patchedHooks = new WeakSet<object>()
	const listeners = new Set<() => void>()

	const urlRefresher: AttachmentUrlRefresher = createAttachmentUrlRefresher(
		reportError,
		() => {
			for (const listener of listeners) listener()
		},
	)

	let webmSupported: boolean | undefined
	let formatVersion = 0

	cleanups.push(
		getModules(withProps<FavoriteActions>('addFavoriteGIF'), actions => {
			if (patchedActions.has(actions)) return
			patchedActions.add(actions)
			cleanups.push(
				before(actions, 'addFavoriteGIF', args => {
					const item = args[0]
					if (item && typeof item === 'object')
						args[0] = normalizeFavorite(item as FavoriteGIF, enabledExtensions)
					return args
				}),
			)
		}),
		getModules(withProps<FavoriteHooks>('useFavoriteGIFsMobile'), hooks => {
			if (patchedHooks.has(hooks)) return
			patchedHooks.add(hooks)
			cleanups.push(
				after(hooks, 'useFavoriteGIFsMobile', result => {
					const rerender = useReRender()
					useEffect(() => {
						listeners.add(rerender)
						return () => {
							listeners.delete(rerender)
						}
					}, [rerender])

					const favorites = (result as FavoritesResult | undefined)?.favorites
					return useMemo(() => {
						if (!Array.isArray(favorites)) return result
						const mapped = favorites.map(item => {
							const normalized = normalizeFavorite(item, enabledExtensions)
							if (
								!selectedExtension(
									[normalized.url, normalized.src],
									enabledExtensions,
								)
							)
								return normalized
							const url =
								typeof normalized.url === 'string'
									? urlRefresher.resolve(normalized.url)
									: normalized.url
							const src =
								typeof normalized.src === 'string'
									? urlRefresher.resolve(normalized.src)
									: normalized.src
							return url === normalized.url && src === normalized.src
								? normalized
								: { ...normalized, url, src }
						})
						if (mapped.every((item, index) => item === favorites[index]))
							return result
						const favoriteResult = result as FavoritesResult
						const firstFavorite = mapped[0]
						return {
							...favoriteResult,
							favorites: mapped,
							...(favoriteResult.favoritesCategory && firstFavorite
								? {
										favoritesCategory: {
											...favoriteResult.favoritesCategory,
											src: firstFavorite.src ?? null,
											format: firstFavorite.format ?? null,
										},
									}
								: {}),
						}
					}, [result, favorites, urlRefresher.version(), formatVersion])
				}),
			)
		}),
		findComponent('GIFFavButton', component => {
			const memo = component as unknown as {
				type: (props: FavoriteButtonProps) => unknown
			}
			if (typeof memo.type !== 'function')
				throw new Error('Discord favorite media button is not a memo component')
			cleanups.push(
				before(
					memo as Record<'type', (props: FavoriteButtonProps) => unknown>,
					'type',
					args => {
						const props = args[0] as FavoriteButtonProps | undefined
						const source = props?.source
						if (!source || typeof source !== 'object' || source.isGIFV)
							return args
						const media = mediaUrlFromSource(source, enabledExtensions)
						if (!media) return args
						args[0] = {
							...props,
							source: {
								...source,
								isGIFV: true,
								embedURI: media.url,
								embedProviderName: source.embedProviderName ?? '',
							},
						}
						return args
					},
				),
			)
		}),
	)

	cleanups.push(
		getModules(
			withProps<{ isVideoFile(filename: string): boolean }>('isVideoFile'),
			module => {
				const supported = module.isVideoFile('favorite-anything.webm')
				if (webmSupported === supported) return
				webmSupported = supported
				if (supported) enabledExtensions.add('.webm')
				else enabledExtensions.delete('.webm')
				formatVersion++
				for (const listener of listeners) listener()
			},
		),
	)

	return () => {
		urlRefresher.stop()
		for (const listener of listeners) listener()
		listeners.clear()
		cleanups.forEach(cleanup => cleanup())
	}
}
