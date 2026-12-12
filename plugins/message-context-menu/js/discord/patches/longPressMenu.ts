import { getModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { instead } from '@valenced/patcher'
import { deferActionSheetTreeReplacement } from '../actionSheetTree'
import { installLongPressOriginCapture } from './longPressOrigin'
import { installReactionButtonBackgroundPatch } from './reactionButtonBackground'
import type { LongPressSheetModule } from '../../types'

const LONG_PRESS_SHEET_PATH =
	'modules/messages/native/long_press/LongPressMessageActionSheet.tsx'
const LOG_PREFIX = '[MessageContextMenu]'

export function installLongPressMenu(
	addCleanup: (cleanup: () => void) => void,
) {
	installLongPressOriginCapture(addCleanup)
	installReactionButtonBackgroundPatch(addCleanup)
	addCleanup(
		getModuleWithImportedPath<LongPressSheetModule>(
			LONG_PRESS_SHEET_PATH,
			module => {
				console.log(LOG_PREFIX, 'long-press sheet module found')
				addCleanup(
					instead(
						module as Record<'default', LongPressSheetModule['default']>,
						'default',
						function (args, original) {
							const result = Reflect.apply(original, this, args)
							return deferActionSheetTreeReplacement(result, args[0])
						},
					),
				)
			},
		),
	)
}
