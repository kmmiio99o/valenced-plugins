import { getStore } from '@valenced/discord/flux'
import { useEffect, useState } from 'react'

interface FavoriteStore {
	favoriteGuildEnabled: boolean
	addChangeListener(listener: () => void): void
	removeChangeListener(listener: () => void): void
}

export function useFavoritesGuildVisibility() {
	const [visible, setVisible] = useState<boolean>()

	useEffect(() => {
		let unsubscribe: (() => void) | undefined
		const cancelLookup = getStore<FavoriteStore>('FavoriteStore', store => {
			const update = () => setVisible(store.favoriteGuildEnabled)
			update()
			store.addChangeListener(update)
			unsubscribe = () => store.removeChangeListener(update)
		})

		return () => {
			cancelLookup()
			unsubscribe?.()
		}
	}, [])

	return visible
}
