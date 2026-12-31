import { callNativeMethod } from '@valenced/modules/native'

const LEGACY_PLUGIN_ID = 'dev.kmmiio99o.custom-app-icons'
let pluginId = 'dev.zaveqo.custom-app-icons'

export interface SetIconResult {
	ok: boolean
	/** `pinned`/`requested` on first apply, `updated` on later switches, `removed` on revert. */
	action?: string
	message?: string
}

declare module '@valenced/modules/native' {
	interface NativeMethods {
		'dev.kmmiio99o.custom-app-icons.setIcon': [
			[iconId: string, dataUri: string],
			SetIconResult,
		]
		'dev.kmmiio99o.custom-app-icons.hasShortcut': [[], boolean]
		'dev.zaveqo.custom-app-icons.setIcon': [
			[iconId: string, dataUri: string],
			SetIconResult,
		]
		'dev.zaveqo.custom-app-icons.hasShortcut': [[], boolean]
	}
}

export function configureNativePlugin(id: string): void {
	pluginId = id
}

/**
 * Pins or updates the home-screen shortcut carrying [dataUri], or removes it
 * when [dataUri] is empty. Always resolves — failures come back as
 * `{ ok: false, message }` so the UI can show the launcher's reason.
 */
export function setLauncherIcon(
	iconId: string,
	dataUri: string,
): Promise<SetIconResult> {
	const args: [string, string] = [iconId, dataUri]
	return pluginId === LEGACY_PLUGIN_ID
		? callNativeMethod('dev.kmmiio99o.custom-app-icons.setIcon', args)
		: callNativeMethod('dev.zaveqo.custom-app-icons.setIcon', args)
}

/**
 * Whether the custom-icon shortcut is currently pinned. Lets the UI reconcile
 * after the user deletes the shortcut straight from the home screen.
 */
export function hasShortcut(): Promise<boolean> {
	return pluginId === LEGACY_PLUGIN_ID
		? callNativeMethod('dev.kmmiio99o.custom-app-icons.hasShortcut', [])
		: callNativeMethod('dev.zaveqo.custom-app-icons.hasShortcut', [])
}
