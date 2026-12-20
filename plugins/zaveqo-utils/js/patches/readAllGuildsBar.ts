import { before } from '@valenced/patcher'
import { ReactJSXRuntime } from '@valenced/react'
import { View } from 'react-native'

type JSXProps = {
	children?: unknown
	onLayout?: unknown
}

type ReactElementLike = {
	props?: {
		accessibilityLabel?: unknown
	}
}

function HiddenReadAllContainer() {
	return null
}

function isReadAllButton(value: unknown): boolean {
	if (!value || typeof value !== 'object') return false
	const props = (value as ReactElementLike).props
	return props?.accessibilityLabel === 'Mark all as read'
}

function hideReadAllButton<Args extends [unknown, unknown?, ...unknown[]]>(
	args: Args,
): Args {
	const [type, rawProps] = args
	if (type !== View || !rawProps || typeof rawProps !== 'object') return args

	const props = rawProps as JSXProps
	if (typeof props.onLayout !== 'function' || !isReadAllButton(props.children))
		return args

	args[0] = HiddenReadAllContainer
	args[1] = {}
	return args
}

export function patchReadAllGuildsBarButton() {
	const cleanups = [
		before(ReactJSXRuntime, 'jsx', hideReadAllButton),
		before(ReactJSXRuntime, 'jsxs', hideReadAllButton),
	]
	return () => cleanups.forEach(cleanup => cleanup())
}
