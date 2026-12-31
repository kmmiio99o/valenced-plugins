import { maybePromptPluginMigration } from './prompt'
import type {
	PluginApiExtensionsOptions,
	PluginOptions,
} from '@valenced/plugins/types'

export function withMigrationPrompt<O extends PluginApiExtensionsOptions>(
	options: PluginOptions<O>,
): PluginOptions<O> {
	const start = options.start
	if (!start) throw new Error('Legacy migration plugin has no start lifecycle.')

	return {
		...options,
		start(api) {
			void maybePromptPluginMigration(api)
			return start.call(this, api)
		},
	}
}
