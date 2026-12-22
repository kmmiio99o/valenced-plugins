import { Stores } from '@valenced/discord/flux'
import { lookupModule } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { lookupGeneratedIconComponent } from '@valenced/utils/discord'
import type { ComponentType } from 'react'
import type { Rest } from './types'

export type ToastVariant =
	| 'default'
	| 'success'
	| 'critical'
	| 'warning'
	| 'info'

export interface PluginToastApi {
	show(
		input:
			| {
					content: string
					key?: string
					variant?: ToastVariant
					duration?: number
			  }
			| string,
	): string
	update(
		id: string,
		patch: {
			content?: string
			key?: string
			variant?: ToastVariant
			duration?: number
		},
	): boolean
	close(id: string): void
}

declare module '@valenced/plugins/types' {
	interface PluginApi {
		toasts: PluginToastApi
	}
}

let pluginToasts: PluginToastApi | undefined
const keyedToastIds = new Map<string, string>()

export function configureToastApi(toasts: PluginToastApi): void {
	pluginToasts = toasts
}

function requireToastApi(): PluginToastApi {
	if (!pluginToasts) throw new Error('Toast API is not initialized')
	return pluginToasts
}

export function showToast(input: {
	content: string
	key?: string
	variant?: ToastVariant
	duration?: number
}): string {
	const toasts = requireToastApi()
	if (input.key) {
		const existingId = keyedToastIds.get(input.key)
		if (existingId && toasts.update(existingId, input)) return existingId
	}

	const id = toasts.show(input)
	if (input.key) keyedToastIds.set(input.key, id)
	return id
}

export function updateToast(
	id: string,
	patch: {
		content?: string
		key?: string
		variant?: ToastVariant
		duration?: number
	},
): boolean {
	return requireToastApi().update(id, patch)
}

export function closeToast(id: string): void {
	requireToastApi().close(id)
	for (const [key, toastId] of keyedToastIds) {
		if (toastId === id) keyedToastIds.delete(key)
	}
}

export function store<T>(name: string): T | undefined {
	return Stores[name] as unknown as T | undefined
}

export function findByProps<T>(...props: string[]): T | undefined {
	return lookupModule(
		(withProps as (...names: string[]) => ReturnType<typeof withProps>)(
			...props,
		),
	)[0] as T | undefined
}

export function toast(text: string): void {
	showToast({ content: text, variant: 'critical' })
}

export function rest(): Rest | undefined {
	return (
		findByProps<Rest>('HTTPResponseError', 'get') ??
		findByProps<Rest>('get', 'post', 'patch')
	)
}

export function findIcon(
	names: string[],
): ComponentType<{ size?: string }> | undefined {
	for (const name of names) {
		const icon = lookupGeneratedIconComponent(name)
		if (icon) return icon as ComponentType<{ size?: string }>
	}
	return undefined
}

export function errorText(error: unknown): string {
	return error instanceof Error ? error.message : String(error)
}
