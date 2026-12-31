import { callNativeMethod } from '@valenced/modules/native'

const LEGACY_PLUGIN_ID = 'dev.kmmiio99o.material-you-expressive'
let pluginId = 'dev.zaveqo.material-you-expressive'

export function configureNativePlugin(id: string): void {
	pluginId = id
}

export function setAvatarShapes(enabled: boolean) {
	return pluginId === LEGACY_PLUGIN_ID
		? callNativeMethod('dev.kmmiio99o.expressive.setAvatarShapes', [enabled])
		: callNativeMethod('dev.zaveqo.material-you-expressive.setAvatarShapes', [
				enabled,
			])
}

declare module '@valenced/modules/native' {
	interface NativeMethods {
		'dev.kmmiio99o.expressive.setAvatarShapes': [[enabled: boolean], null]
		'dev.zaveqo.material-you-expressive.setAvatarShapes': [
			[enabled: boolean],
			null,
		]
	}
}
