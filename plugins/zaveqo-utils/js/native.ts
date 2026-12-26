import { callNativeMethod } from '@valenced/modules/native'
import type { Mp4ToGifConfig } from './settings/types'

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
	}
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
