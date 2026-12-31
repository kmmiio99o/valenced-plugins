import { callNativeMethod } from '@valenced/modules/native'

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
	}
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
	return callNativeMethod('dev.kmmiio99o.custom-app-icons.setIcon', [
		iconId,
		dataUri,
	])
}

/**
 * Whether the custom-icon shortcut is currently pinned. Lets the UI reconcile
 * after the user deletes the shortcut straight from the home screen.
 */
export function hasShortcut(): Promise<boolean> {
	return callNativeMethod('dev.kmmiio99o.custom-app-icons.hasShortcut', [])
}
