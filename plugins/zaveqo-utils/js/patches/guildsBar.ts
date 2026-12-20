import { beforeJSX } from '@valenced/react/jsx-runtime'
import { createElement } from 'react'
import { findComponent } from './componentFinder'
import ReadAllGuildsBarButton from './readAllGuildsBarButton'
import type { ComponentType } from 'react'
import type { Settings } from '../settings/types'

type Props = {
	nativeID?: string
	sections?: number[]
	renderItem?: RenderItemFn
}

type RenderItemFn = (
	section: number,
	item?: number,
	instance?: unknown,
) => unknown

export function patchGuildsBar(
	settings: Settings,
	readAllPluginStatus: boolean | undefined,
) {
	return findComponent('FastList', component =>
		beforeJSX(component as ComponentType<any>, ([type, props, key]) => {
			const listProps = props as Props
			if (
				listProps.nativeID !== 'guilds-bar-fast-list' ||
				!Array.isArray(listProps.sections)
			)
				return [type, props, key]

			const sections = [...listProps.sections]
			const readAllSection = (listProps.sections[1] ?? 0) > 0 ? 1 : 0
			const moveReadAllToYouBar =
				readAllPluginStatus === true &&
				settings.moveReadAllToYouBar &&
				settings.moveDmsToYouBar
			const preserveReadAll =
				(readAllPluginStatus === undefined ||
					(readAllPluginStatus === true && !moveReadAllToYouBar)) &&
				((readAllSection === 1 && settings.moveFavoritesToYouBar) ||
					(readAllSection === 0 && settings.moveDmsToYouBar))

			if (
				settings.moveDmsToYouBar &&
				!(preserveReadAll && readAllSection === 0)
			)
				sections[0] = 0
			if (
				settings.moveFavoritesToYouBar &&
				!(preserveReadAll && readAllSection === 1)
			)
				sections[1] = 0
			if (settings.moveDmsToYouBar) sections[5] = 0

			const keepReadAllOnGuildsBar =
				readAllPluginStatus === true && preserveReadAll
			if (keepReadAllOnGuildsBar) sections[readAllSection] = 1

			const renderItem = listProps.renderItem
			const nextRenderItem =
				keepReadAllOnGuildsBar && typeof renderItem === 'function'
					? (section: number, item?: number, instance?: unknown) =>
							section === readAllSection && item === 0
								? createElement(ReadAllGuildsBarButton)
								: renderItem(section, item, instance)
					: renderItem

			return [type, { ...listProps, sections, renderItem: nextRenderItem }, key]
		}),
	)
}
