import { Dispatcher } from '@valenced/discord/common/flux'
import { Platform } from 'react-native'
import { hasShortcut, setLauncherIcon } from './native'
import { showToast } from './ui/toasts'
import type { PluginApi } from '@valenced/plugins/types'
import type { Settings } from './settings/types'

/** Discord's own ids look like `AppIcon`; ours are namespaced so the patches can tell them apart. */
export const ICON_ID_PREFIX = 'custom:'

/** Shape `AppIconConstants.getIconById` hands to the row renderer. */
export interface AppIconEntry {
	id: string
	/** Metro asset ref for official icons, `{ uri }` data URI for custom ones. */
	iconSource: unknown
	name: string | null
	isPremium?: boolean
	[key: string]: unknown
}

type Api = PluginApi<{ jsonStorage: Settings }>

let state: Settings = { icons: {}, activeId: null }
let storage: Api['jsonStorage'] | null = null
let reportError: ((error: unknown) => void) | null = null

/** Called once from `start` after the storage has been read. */
export function initState(api: Api): void {
	storage = api.jsonStorage
	reportError = error => api.plugin.reportError(error)
	state = api.jsonStorage.cache
		? (api.jsonStorage.cache as Settings)
		: { icons: {}, activeId: null }
}

export function getState(): Settings {
	return state
}

/** Writes the next settings both to the in-memory snapshot (read by patches) and to disk. */
async function commit(next: Settings): Promise<void> {
	state = next
	if (storage) await storage.set(next, true)
}

function isCustomId(id: unknown): id is string {
	return typeof id === 'string' && id.startsWith(ICON_ID_PREFIX)
}

/** The applied custom icon id, or `null` when a native icon is showing. */
export function activeCustomId(): string | null {
	if (!isCustomId(state.activeId)) return null
	const key = state.activeId.slice(ICON_ID_PREFIX.length)
	return state.icons[key] ? state.activeId : null
}

/**
 * Resolves a custom id to the entry Discord's `getIconById` would return, so
 * `AppIcon` renders the stored data URI; `null` for Discord's own ids.
 */
export function resolveCustomIcon(id: unknown): AppIconEntry | null {
	if (!isCustomId(id)) return null
	const key = id.slice(ICON_ID_PREFIX.length)
	const icon = state.icons[key]
	if (!icon) return null
	return {
		id,
		iconSource: { uri: icon.dataUri },
		name: icon.name,
		isPremium: false,
	}
}

/**
 * Applies a custom icon: hands the bitmap to the launcher via the native
 * shortcut bridge, records it as active, then lets the app re-read the state.
 *
 * Resolves `false` (with a toast explaining why) instead of throwing, because
 * both the settings page and Discord's own picker call this.
 */
export async function applyCustomIcon(id: string): Promise<boolean> {
	if (!isCustomId(id)) return false
	const icon = state.icons[id.slice(ICON_ID_PREFIX.length)]
	if (!icon) return false

	if (Platform.OS !== 'android') {
		showToast('Home screen icons can only be changed on Android.')
		return false
	}

	try {
		const result = await setLauncherIcon(id, icon.dataUri)
		if (!result.ok) {
			showToast(result.message || 'Couldn’t apply that icon.')
			return false
		}
		await commit({ ...state, activeId: id })
		Dispatcher.dispatch({ type: 'APP_ICON_UPDATED' })
		if (result.action === 'requested')
			showToast('Confirm the home screen prompt to add the icon.')
		return true
	} catch (error) {
		reportError?.(error)
		showToast('Couldn’t apply that icon.')
		return false
	}
}

/** Removes the home-screen shortcut and forgets the active custom icon. */
export async function revertCustomIcon(): Promise<boolean> {
	const id = activeCustomId()
	if (!id) return true

	try {
		const result = await setLauncherIcon(id, '')
		if (!result.ok)
			showToast(result.message || 'Couldn’t remove the home screen shortcut.')
	} catch (error) {
		reportError?.(error)
		showToast('Couldn’t remove the home screen shortcut.')
	}

	await commit({ ...state, activeId: null })
	Dispatcher.dispatch({ type: 'APP_ICON_UPDATED' })
	return true
}

/** Stores a freshly picked image as a new (not yet applied) custom icon. */
export async function addCustomIcon(
	dataUri: string,
	name: string,
): Promise<void> {
	const key = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
	await commit({
		...state,
		icons: {
			...state.icons,
			[key]: { name, dataUri, createdAt: Date.now() },
		},
	})
	// The App Icon screen's category reads module state during render, so it
	// re-renders through Discord's own APP_ICON_UPDATED subscription.
	Dispatcher.dispatch({ type: 'APP_ICON_UPDATED' })
}

/**
 * Deletes an icon, pulling the home-screen shortcut down with it.
 *
 * The shortcut is removed whenever the applied icon is the one being deleted
 * *or* whenever `activeId` no longer points at a stored icon — an orphaned
 * state that must never keep a shortcut alive on the launcher.
 */
export async function removeCustomIcon(key: string): Promise<void> {
	const icons = { ...state.icons }
	delete icons[key]

	const active = state.activeId
	const activeGone =
		!active ||
		!isCustomId(active) ||
		!icons[active.slice(ICON_ID_PREFIX.length)]

	if (activeGone) {
		try {
			const result = await setLauncherIcon(ICON_ID_PREFIX + key, '')
			if (!result.ok)
				showToast(result.message || 'Couldn’t remove the home screen shortcut.')
		} catch (error) {
			reportError?.(error)
			showToast('Couldn’t remove the home screen shortcut.')
		}
	}

	await commit({
		...state,
		icons,
		activeId: activeGone ? null : active,
	})
	Dispatcher.dispatch({ type: 'APP_ICON_UPDATED' })
}

/**
 * Reconciles `activeId` with what is actually pinned on the launcher: the
 * user can delete the shortcut straight from the home screen, and the pick
 * must un-pick itself the next time an icon page is shown.
 *
 * @returns whether anything changed.
 */
export async function syncWithLauncher(): Promise<boolean> {
	if (Platform.OS !== 'android' || !state.activeId) return false

	try {
		if (await hasShortcut()) return false
		await commit({ ...state, activeId: null })
		Dispatcher.dispatch({ type: 'APP_ICON_UPDATED' })
		return true
	} catch (error) {
		reportError?.(error)
		return false
	}
}
