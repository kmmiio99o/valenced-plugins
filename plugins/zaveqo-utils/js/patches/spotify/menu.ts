import { AssetsRegistry, getAssetIdByName } from '@valenced/assets'
import { after } from '@valenced/patcher'
import { ReactJSXRuntime } from '@valenced/react'
import { cloneElement } from 'react'
import { findIcon } from './discord'
import { sendAlbumLink, sendInvite, sendSongLink } from './send'
import type { ReactElement } from 'react'
import type { Settings } from '../../settings/types'
import type { MenuItem } from './types'

const LABELS: Record<string, 1> = {
	Camera: 1,
	Photos: 1,
	Poll: 1,
	Files: 1,
	Apps: 1,
}

const ICON_PATTERNS = [
	/camera/i,
	/image|photo|picture|gallery/i,
	/poll/i,
	/paperclip|attach|file|document/i,
	/\bapps?\b|sparkle|robot|bot/i,
]

const OPTIONS: {
	setting: keyof Settings
	label: string
	run: () => void
}[] = [
	{ setting: 'spotifySendInvite', label: 'Send listen along', run: sendInvite },
	{
		setting: 'spotifySendSongLink',
		label: 'Send song link',
		run: sendSongLink,
	},
	{
		setting: 'spotifySendAlbumLink',
		label: 'Send playing album',
		run: sendAlbumLink,
	},
]

const IDENTIFIERS = ['id', 'key', 'testID', 'nativeID', 'index', 'state']
const PRESS_HANDLERS = [
	'action',
	'onPress',
	'onSelect',
	'onClick',
	'callback',
	'handler',
]
const cachedAssetNames = new Map<number, string>()

function iconName(item: MenuItem): string {
	if (!item || typeof item !== 'object') return ''
	const source = item.iconSource
	if (typeof source === 'number') {
		const cached = cachedAssetNames.get(source)
		if (cached !== undefined) return cached
		let asset: { name?: string } | undefined
		try {
			asset = (
				AssetsRegistry as unknown as {
					getAssetByID(id: number): { name?: string } | undefined
				}
			).getAssetByID(source)
		} catch {
			return ''
		}
		const name = asset?.name ?? ''
		cachedAssetNames.set(source, name)
		return name
	}
	const component = item.IconComponent as
		| { displayName?: string; name?: string }
		| undefined
	return component?.displayName ?? component?.name ?? ''
}

function isPlusMenu(items: MenuItem[]): boolean {
	const labelHits = items.filter(
		item =>
			!!item && typeof item.label === 'string' && LABELS[item.label] === 1,
	).length
	if (labelHits >= 2) return true

	const found = new Set<number>()
	let hasStrongIcon = false
	for (const item of items) {
		if (!item || typeof item !== 'object') continue
		const name = iconName(item)
		ICON_PATTERNS.forEach((pattern, index) => {
			if (!pattern.test(name)) return
			found.add(index)
			if (index === 0 || index === 2) hasStrongIcon = true
		})
	}
	return hasStrongIcon && found.size >= 3
}

function makeItem(
	template: MenuItem,
	label: string,
	run: () => void,
): MenuItem {
	let lastPress = 0
	const press = () => {
		if (Date.now() - lastPress < 1500) return
		lastPress = Date.now()
		setTimeout(run, 0)
	}
	const item: MenuItem = { ...template, label }
	for (const key of IDENTIFIERS) delete item[key]
	for (const key of PRESS_HANDLERS)
		if (key in template || key === 'action') item[key] = press

	const spotifyIcon = findIcon(['SpotifyNeutralIcon', 'MusicIcon', 'PlayIcon'])
	for (const key of ['iconSource', 'IconComponent']) delete item[key]
	const assetId = getAssetIdByName('ic_spotify_white_16px')
	if (assetId != null) item.iconSource = assetId
	if (spotifyIcon) item.IconComponent = spotifyIcon
	return item
}

function decorateElement(element: unknown, settings: Settings): unknown {
	const candidate = element as ReactElement<{ items?: unknown }> | null
	const items = candidate?.props?.items
	if (
		!candidate ||
		!Array.isArray(items) ||
		items.length < 2 ||
		items.length > 24
	)
		return element
	const menuItems = items as MenuItem[]
	if (!isPlusMenu(menuItems)) return element

	const additions = OPTIONS.filter(option => settings[option.setting])
	if (
		!additions.length ||
		menuItems.some(
			item => !!item && OPTIONS.some(option => option.label === item.label),
		)
	)
		return element
	const template = menuItems.find(item => typeof item?.label === 'string')
	if (!template) return element

	return cloneElement(candidate, {
		items: menuItems.concat(
			additions.map(option => makeItem(template, option.label, option.run)),
		),
	} as never)
}

export function patchSpotifyMenu(settings: Settings): () => void {
	const cleanups: (() => void)[] = []
	for (const method of ['jsx', 'jsxs'] as const) {
		cleanups.push(
			after(
				ReactJSXRuntime as unknown as Record<
					typeof method,
					(...args: unknown[]) => unknown
				>,
				method,
				result => decorateElement(result, settings) as never,
			),
		)
	}
	return () => cleanups.forEach(cleanup => cleanup())
}
