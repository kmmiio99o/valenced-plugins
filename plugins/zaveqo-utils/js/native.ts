import { callNativeMethod } from '@valenced/modules/native'
import { Platform } from 'react-native'
import type { Mp4ToGifConfig } from './settings/types'

/**
 * Platforms that ship the native MP4-to-GIF encoder — Android loads
 * libmp4togif.so, iOS links the same GifEncoder.cpp source into its
 * plugin.dylib. Coarse platform level only; ABI and native-half checks
 * come from probeMp4ToGifSupport().
 */
export const mp4ToGifSupported =
	Platform.OS === 'android' || Platform.OS === 'ios'

export interface ConvertedGif {
	uri: string
	filename: string
	bytes: number
	width: number
	height: number
	fps: number
}

declare module '@valenced/modules/native' {
	interface NativeMethods {
		'dev.zaveqo.zaveqo-utils.convertMp4ToGif': [
			[uri: string, filename: string, options: string],
			ConvertedGif,
		]
		'dev.zaveqo.zaveqo-utils.mp4ToGifSupported': [[], boolean]
	}
}

const MP4_TO_GIF_SUPPORTED_METHOD = 'dev.zaveqo.zaveqo-utils.mp4ToGifSupported'

let supportProbe: Promise<boolean> | null = null

function computeMp4ToGifSupport(): Promise<boolean> {
	if (!mp4ToGifSupported) return Promise.resolve(false)
	const probe = callNativeMethod(MP4_TO_GIF_SUPPORTED_METHOD, [])
		.then(result => result === true)
		.catch((error: unknown) => {
			const message = String(error)
			// Each host names a missing native method differently; that means
			// the native half (dylib / plugin.jar) did not load. Any other
			// failure stays optimistic so a bridge hiccup never locks the
			// feature off — it fails loud at conversion time instead.
			if (
				message.includes('Method not implemented') ||
				message.includes('Native bridge method not registered')
			)
				return false
			return true
		})
	const timeout = new Promise<boolean>(resolve =>
		setTimeout(() => resolve(mp4ToGifSupported), 2000),
	)
	return Promise.race([probe, timeout])
}

/**
 * Session-cached capability probe: encoder build for this platform, ABI the
 * bundled libmp4togif.so ships for (arm64-v8a / x86_64 only), and the native
 * half actually loaded. Resolves fast; never rejects.
 */
export function probeMp4ToGifSupport(): Promise<boolean> {
	if (!supportProbe) supportProbe = computeMp4ToGifSupport()
	return supportProbe
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null
}

export async function convertMp4ToGif(
	uri: string,
	filename: string,
	options: Mp4ToGifConfig,
): Promise<ConvertedGif> {
	const result = await callNativeMethod(
		'dev.zaveqo.zaveqo-utils.convertMp4ToGif',
		[uri, filename, JSON.stringify(options)],
	)
	if (
		!isRecord(result) ||
		typeof result.uri !== 'string' ||
		typeof result.filename !== 'string' ||
		typeof result.bytes !== 'number' ||
		typeof result.width !== 'number' ||
		typeof result.height !== 'number' ||
		typeof result.fps !== 'number'
	)
		throw new Error('The GIF converter returned an invalid result')
	return {
		uri: result.uri,
		filename: result.filename,
		bytes: result.bytes,
		width: result.width,
		height: result.height,
		fps: result.fps,
	}
}
