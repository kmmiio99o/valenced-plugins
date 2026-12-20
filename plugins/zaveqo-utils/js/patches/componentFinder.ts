import { getModules } from '@valenced/modules/finders'
import { createFilterGenerator } from '@valenced/modules/finders/filters'
import type { ComponentType } from 'react'

type ComponentLike = {
	displayName?: string
	name?: string
	render?: unknown
	type?: unknown
}

function getComponentName(value: unknown): string | undefined {
	if (typeof value === 'function')
		return (value as ComponentLike).displayName ?? value.name
	if (!value || typeof value !== 'object') return

	const component = value as ComponentLike
	return (
		component.displayName ??
		getComponentName(component.render) ??
		getComponentName(component.type)
	)
}

const withComponent = createFilterGenerator<[name: string]>(
	([name], _id, exports) => {
		if (!exports || typeof exports !== 'object') return false
		const module = exports as Record<string, unknown>
		return (
			getComponentName(module[name]) === name ||
			getComponentName(module.default) === name
		)
	},
	([name]) => `zaveqo-utils.component(${name})`,
)

export function findComponent(
	name: string,
	onFound: (component: ComponentType<any>) => void,
) {
	return getModules(
		withComponent(name),
		exports => {
			const module = exports as Record<string, unknown>
			const key = getComponentName(module[name]) === name ? name : 'default'
			const component = module[key]
			if (typeof component === 'function' || typeof component === 'object')
				onFound(component as ComponentType<any>)
		},
		{ max: 1, returnNamespace: true },
	)
}

export { getComponentName }
