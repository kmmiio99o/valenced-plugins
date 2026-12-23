import { getModules } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'

const Signatures = new Set(['ex', 'is', 'hm'])
const Attachment =
	/^https:\/\/(?:cdn\.discordapp\.com|media\.discordapp\.net)\/(?:attachments|ephemeral-attachments)\//i
const RefreshMargin = 60 * 60 * 1000

type Parts = [base: string, query: string, hash: string]
const split = (url: string): Parts => {
	const hashAt = url.indexOf('#')
	const end = hashAt < 0 ? url.length : hashAt
	const queryAt = url.indexOf('?')
	const at = queryAt < 0 || queryAt > end ? -1 : queryAt
	return [
		url.slice(0, at < 0 ? end : at),
		at < 0 ? '' : url.slice(at + 1, end),
		hashAt < 0 ? '' : url.slice(hashAt),
	]
}
const signedParams = (query: string) =>
	query
		.split('&')
		.filter(param => Signatures.has(param.split('=', 1)[0]!.toLowerCase()))
const canonical = (url: string) => split(url)[0]

export const isAttachmentUrl = (url: unknown): url is string =>
	typeof url === 'string' && Attachment.test(url)

export function signatureOnlyUrl(url: string) {
	const [base, query, hash] = split(url)
	const params = signedParams(query)
	return `${base}${params.length ? `?${params.join('&')}` : ''}${hash}`
}

export function makeVideoThumbnail(
	url: string,
	width?: number,
	height?: number,
) {
	const [base, query, hash] = split(url)
	const w =
		width && height && width > 0 && height > 0 ? Math.min(width, 480) : 480
	const h =
		width && height && width > 0 && height > 0
			? Math.max(1, Math.round((height * w) / width))
			: 270
	return `${base.replace('cdn.discordapp.com', 'media.discordapp.net')}?${[
		...signedParams(query),
		'format=png',
		`width=${w}`,
		`height=${h}`,
	].join('&')}${hash}`
}

function freshUrl(fresh: string, original: string) {
	const [base, query, hash] = split(fresh)
	const [, oldQuery, oldHash] = split(original)
	const params = query.split('&').filter(Boolean)
	const keys = new Set(
		params.map(param => param.split('=', 1)[0]!.toLowerCase()),
	)
	for (const param of oldQuery.split('&').filter(Boolean)) {
		const key = param.split('=', 1)[0]!.toLowerCase()
		if (!Signatures.has(key) && !keys.has(key)) {
			params.push(param)
			keys.add(key)
		}
	}
	return `${base}${params.length ? `?${params.join('&')}` : ''}${oldHash || hash}`
}

export interface AttachmentUrlRefresher {
	resolve(url: string): string
	version(): number
	stop(): void
}

export function createAttachmentUrlRefresher(
	reportError: (error: unknown) => void,
	onRefresh: () => void,
): AttachmentUrlRefresher {
	const refreshed = new Map<string, string>()
	const pending = new Set<string>()
	let utils:
		| { maybeRefreshAttachmentUrl(url: string): Promise<string> }
		| undefined
	let version = 0
	let stopped = false
	const cleanup = getModules(
		withProps<{ maybeRefreshAttachmentUrl(url: string): Promise<string> }>(
			'maybeRefreshAttachmentUrl',
		),
		module => {
			utils = module
		},
	)

	return {
		resolve(url) {
			const expiry =
				Number.parseInt(/[?&]ex=([0-9a-f]+)/i.exec(url)?.[1] ?? '', 16) * 1000
			if (
				!utils ||
				!isAttachmentUrl(url) ||
				!expiry ||
				expiry > Date.now() + RefreshMargin
			)
				return url
			const key = canonical(url)
			const fresh = refreshed.get(key)
			if (fresh) return freshUrl(fresh, url)
			if (!pending.has(key)) {
				pending.add(key)
				void utils
					.maybeRefreshAttachmentUrl(url)
					.then(next => {
						if (stopped) return
						if (next && next !== url) {
							refreshed.set(key, next)
							version++
							onRefresh()
						}
					})
					.catch(reportError)
					.finally(() => pending.delete(key))
			}
			return url
		},
		version: () => version,
		stop() {
			stopped = true
			cleanup()
			pending.clear()
			refreshed.clear()
		},
	}
}
