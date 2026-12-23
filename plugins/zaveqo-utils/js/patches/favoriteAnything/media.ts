import {
	isAttachmentUrl,
	makeVideoThumbnail,
	signatureOnlyUrl,
} from './attachmentUrls'

const FavoriteFormat = { None: 0, Image: 1, Video: 2 } as const

export interface MediaSource {
	isGIFV?: boolean
	uri?: string
	sourceURI?: string
	embedURI?: string
	videoURI?: string
	embedProviderName?: string
	[key: string]: unknown
}

export interface FavoriteGIF {
	url?: string
	src?: string
	gifSrc?: string | null
	format?: number
	width?: number
	height?: number
	[key: string]: unknown
}

export const FavoriteImageExtensions = new Set([
	'.png',
	'.jpg',
	'.jpeg',
	'.webp',
	'.gif',
])
export const FavoriteVideoExtensions = new Set(['.mp4', '.webm', '.mov', '.qt'])

export const FavoriteExtensions = new Set([
	...FavoriteImageExtensions,
	...FavoriteVideoExtensions,
])

export function isVideoExtension(extension: string): boolean {
	return FavoriteVideoExtensions.has(extension)
}

export function extensionOf(value: unknown): string | undefined {
	if (typeof value !== 'string' || value.length === 0) return
	const path = value.split(/[?#]/, 1)[0]!
	const filename = path.slice(path.lastIndexOf('/') + 1)
	const dot = filename.lastIndexOf('.')
	if (dot >= 0) return filename.slice(dot).toLowerCase()
}

export function selectedExtension(
	values: unknown[],
	enabledExtensions: ReadonlySet<string>,
): string | undefined {
	for (const value of values) {
		const extension = extensionOf(value)
		if (!extension) continue
		return enabledExtensions.has(extension) ? extension : undefined
	}
	return undefined
}

export function mediaUrlFromSource(
	source: MediaSource,
	enabledExtensions: ReadonlySet<string>,
): { extension: string; url: string } | undefined {
	if (typeof source.videoURI === 'string') {
		const extension = extensionOf(source.videoURI)
		return extension &&
			FavoriteVideoExtensions.has(extension) &&
			enabledExtensions.has(extension)
			? { extension, url: source.videoURI }
			: undefined
	}

	for (const value of [source.embedURI, source.sourceURI, source.uri]) {
		const extension = extensionOf(value)
		if (typeof value !== 'string' || !extension) continue
		return enabledExtensions.has(extension)
			? { extension, url: value }
			: undefined
	}
}

export function normalizeFavorite(
	item: FavoriteGIF,
	enabledExtensions: ReadonlySet<string>,
): FavoriteGIF {
	if (item.format === FavoriteFormat.None) return item
	const extension = selectedExtension([item.url, item.src], enabledExtensions)
	if (!extension) return item

	const video = isVideoExtension(extension)
	let src = item.src
	let gifSrc = item.gifSrc
	if (
		video &&
		typeof item.url === 'string' &&
		!isVideoExtension(extensionOf(src) ?? '')
	) {
		src = isAttachmentUrl(item.url) ? signatureOnlyUrl(item.url) : item.url
	}
	if (
		video &&
		typeof item.url === 'string' &&
		isAttachmentUrl(item.url) &&
		(typeof gifSrc !== 'string' || gifSrc.length === 0)
	) {
		gifSrc = makeVideoThumbnail(item.url, item.width, item.height)
	}

	const format = video
		? FavoriteFormat.Video
		: extension === '.gif'
			? item.format
			: FavoriteFormat.Image
	if (src === item.src && gifSrc === item.gifSrc && format === item.format)
		return item
	return { ...item, src, gifSrc, format }
}
