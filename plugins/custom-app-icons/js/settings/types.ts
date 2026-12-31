export interface CustomIcon {
	/** Display name shown in the picker rows. */
	name: string
	/** Data URI (`data:image/png;base64,…`) passed straight to `Image`/`FastImage`. */
	dataUri: string
	createdAt: number
}

export interface Settings {
	icons: Record<string, CustomIcon>
	/** Id of the custom icon currently applied to the home screen, or `null`. */
	activeId: string | null
}

/**
 * Rebuilds settings from storage, dropping anything malformed so a corrupt
 * document can never take the patches down with it.
 */
export function readSettings(raw: unknown): Settings {
	const source =
		raw && typeof raw === 'object' ? (raw as Partial<Settings>) : {}
	const icons: Record<string, CustomIcon> = {}

	if (source.icons && typeof source.icons === 'object') {
		for (const [key, value] of Object.entries(source.icons)) {
			if (
				value &&
				typeof value === 'object' &&
				typeof (value as CustomIcon).name === 'string' &&
				typeof (value as CustomIcon).dataUri === 'string'
			) {
				const icon = value as CustomIcon
				icons[key] = {
					name: icon.name,
					dataUri: icon.dataUri,
					createdAt: typeof icon.createdAt === 'number' ? icon.createdAt : 0,
				}
			}
		}
	}

	return {
		icons,
		activeId: typeof source.activeId === 'string' ? source.activeId : null,
	}
}
