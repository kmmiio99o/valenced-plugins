import { beforeJSX } from '@valenced/react/jsx-runtime'
import { findComponent } from './componentFinder'
import type { ComponentType } from 'react'

function HiddenProfileNote() {
	return null
}

export function patchUserProfileNote() {
	return findComponent('UserProfileNote', component =>
		beforeJSX(
			component as ComponentType<Record<string, never>>,
			([, props, key]) => [HiddenProfileNote, props, key],
		),
	)
}
