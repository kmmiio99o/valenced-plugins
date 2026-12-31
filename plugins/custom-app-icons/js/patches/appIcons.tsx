import { getModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { after, instead } from '@valenced/patcher'
import {
	CustomIconsSection,
	setIconSection,
} from '../components/CustomIconsSection'
import {
	activeCustomId,
	applyCustomIcon,
	ICON_ID_PREFIX,
	resolveCustomIcon,
	revertCustomIcon,
} from '../state'
import type { ComponentType, ReactElement } from 'react'
import type { IconSectionProps } from '../components/CustomIconsSection'

/** Import-tracker paths from Discord's bundle. */
const APP_ICON_UTILS_PATH = 'modules/app_icons/native/AppIconUtils.tsx'
const APP_ICON_CONSTANTS_PATH = 'modules/app_icons/native/AppIconConstants.tsx'
const APP_ICON_ROWS_PATH = 'modules/app_icons/native/AppIconRows.tsx'

interface AppIconUtilsModule {
	setAppIcon(id: string, premiumType?: number): Promise<boolean>
}

interface AppIconConstantsModule {
	getIconById(id: string): unknown
}

interface AppIconRowsModule {
	default: (props: {
		onSelect: (id: string) => void
		pendingAppIconId?: string | null
	}) => ReactElement
}

function findIconSection(node: unknown): ReactElement | null {
	if (typeof node !== 'object' || node === null || !('props' in node))
		return null
	const element = node as ReactElement
	const props = element.props as Record<string, unknown>
	if (
		Array.isArray(props.icons) &&
		typeof props.title === 'string' &&
		typeof props.onSelect === 'function'
	) {
		return element
	}
	const children = props.children
	if (Array.isArray(children)) {
		for (const child of children) {
			const found = findIconSection(child)
			if (found) return found
		}
		return null
	}
	return findIconSection(children)
}

/**
 * Wires the plugin into Discord's App Icon screen without touching Discord's
 * own list or radios:
 *
 * - `AppIconRows` gets a custom category rendered through Discord's own
 *   section and `AppIconRow` components (selection only pins the shortcut).
 * - `getIconById` resolves `custom:` ids to the stored data URI so `AppIcon`
 *   can render the row previews.
 * - `setAppIcon` routes `custom:` ids to the shortcut bridge as a safety net
 *   and drops the custom home-screen shortcut when a Discord icon takes over.
 *
 * Returns a function that removes every patch.
 */
export function installAppIconPatches(): () => void {
	const unsubs: Array<() => void> = []
	const add = (unsub: () => void) => {
		unsubs.push(unsub)
	}

	add(
		getModuleWithImportedPath<AppIconUtilsModule>(
			APP_ICON_UTILS_PATH,
			module => {
				add(
					instead(module, 'setAppIcon', function (args, original) {
						const id = args[0]
						if (typeof id === 'string' && id.startsWith(ICON_ID_PREFIX))
							return applyCustomIcon(id)

						// A Discord icon takes over: drop the custom shortcut first so
						// the home screen matches what Discord is about to switch to.
						if (activeCustomId()) {
							return revertCustomIcon().then(() =>
								Reflect.apply(original, this, args),
							)
						}
						return Reflect.apply(original, this, args)
					}),
				)
			},
		),
	)

	add(
		getModuleWithImportedPath<AppIconConstantsModule>(
			APP_ICON_CONSTANTS_PATH,
			module => {
				add(
					instead(module, 'getIconById', function (args, original) {
						return (
							resolveCustomIcon(args[0]) ?? Reflect.apply(original, this, args)
						)
					}),
				)
			},
		),
	)

	add(
		getModuleWithImportedPath<AppIconRowsModule>(APP_ICON_ROWS_PATH, module => {
			add(
				after(
					module as Record<'default', AppIconRowsModule['default']>,
					'default',
					result => {
						const type = findIconSection(result)?.type
						if (typeof type === 'function')
							setIconSection(type as ComponentType<IconSectionProps>)

						return (
							<>
								{result}
								<CustomIconsSection />
							</>
						)
					},
				),
			)
		}),
	)

	return () => {
		for (const unsub of [...unsubs]) unsub()
	}
}
