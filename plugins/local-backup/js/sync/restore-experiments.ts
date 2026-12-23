import { experimentOverrides } from './appearance-state'
import type { PluginApi } from '@valenced/plugins/types'
import type { ExperimentOverrideBackup } from '../types'

export async function restoreExperiments(
	api: PluginApi,
	experiments: Record<string, ExperimentOverrideBackup>,
	issues: string[],
): Promise<void> {
	let current: Record<string, ExperimentOverrideBackup>
	try {
		current = experimentOverrides(api)
	} catch (error) {
		issues.push(
			`Current experiment overrides could not be read: ${error instanceof Error ? error.message : String(error)}`,
		)
		return
	}
	for (const [experimentId, descriptor] of Object.entries(current)) {
		if (experimentId in experiments) continue
		try {
			api.unscoped.discord.common.flux.Dispatcher.dispatch({
				type: 'EXPERIMENT_OVERRIDE_BUCKET',
				experimentId,
				experimentBucket: null,
				experimentType: descriptor.type,
			})
		} catch (error) {
			issues.push(
				`Experiment ${experimentId} could not be cleared: ${error instanceof Error ? error.message : String(error)}`,
			)
		}
	}
	for (const [experimentId, descriptor] of Object.entries(experiments)) {
		try {
			api.unscoped.discord.common.flux.Dispatcher.dispatch({
				type: 'EXPERIMENT_OVERRIDE_BUCKET',
				experimentId,
				experimentBucket: descriptor.bucket,
				experimentType: descriptor.type,
			})
		} catch (error) {
			issues.push(
				`Experiment ${experimentId} could not be restored: ${error instanceof Error ? error.message : String(error)}`,
			)
		}
	}
}
