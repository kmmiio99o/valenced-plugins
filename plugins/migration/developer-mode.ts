import { getJsonStorage, pluginStoragePathFor } from '@valenced/json-storage'
import {
	callNativeMethod,
	callNativeMethodSync,
} from '@valenced/modules/native'
import { HIDDEN_API_PLUGIN_ID } from './api'
import type { JsonStorage } from '@valenced/json-storage'

interface DeveloperModeBootstrap {
	reloadRequested: boolean
	snapshotTaken: boolean
	preserveDeveloperMode: boolean
	requiredByUser: boolean
}

const MIGRATION_STATE_PLUGIN_ID = 'dev.kmmiio99o.plugin-migration-state'
const DEFAULT_BOOTSTRAP_STATE: DeveloperModeBootstrap = {
	reloadRequested: false,
	snapshotTaken: false,
	preserveDeveloperMode: false,
	requiredByUser: false,
}

function getBootstrapStorage(): JsonStorage<DeveloperModeBootstrap> {
	return getJsonStorage(
		pluginStoragePathFor(
			MIGRATION_STATE_PLUGIN_ID,
			'developer-mode-bootstrap.json',
		),
		{ default: DEFAULT_BOOTSTRAP_STATE },
	)
}

export async function enableDeveloperModeForMigration(): Promise<
	'reload' | 'retry' | 'recovery'
> {
	const storage = getBootstrapStorage()
	const previousAttempt = await storage.get()
	if (previousAttempt.reloadRequested) return 'retry'

	let state = previousAttempt
	if (!state.snapshotTaken) {
		const slots = callNativeMethodSync('valenced.plugins.states.getSlots', [])
		const constants = callNativeMethodSync('valenced.plugins.getConstants', [])
		if (
			typeof constants?.defaultsOnlySlot === 'string' &&
			constants.defaultsOnlySlot.length > 0 &&
			slots.oneShot === constants.defaultsOnlySlot
		) {
			return 'recovery'
		}

		const pluginStates = callNativeMethodSync(
			'valenced.plugins.states.read',
			[],
		)
		const hiddenState = pluginStates[slots.active]?.[HIDDEN_API_PLUGIN_ID]
		state = {
			reloadRequested: false,
			snapshotTaken: true,
			preserveDeveloperMode: hiddenState?.enabled ?? false,
			requiredByUser: hiddenState?.requiredByUser ?? false,
		}
		await storage.set(state, true)
	}

	await storage.set({ ...state, reloadRequested: true }, true)
	try {
		await callNativeMethod('valenced.plugins.setEnabled', [
			HIDDEN_API_PLUGIN_ID,
			true,
			state.requiredByUser,
		])
		return 'reload'
	} catch (error) {
		await storage.set({ ...state, reloadRequested: false }, true)
		throw error
	}
}

export async function wasDeveloperModeEnabledBeforeBootstrap(): Promise<boolean> {
	return (await getBootstrapStorage().get()).preserveDeveloperMode
}

export async function resetDeveloperModeBootstrap(): Promise<void> {
	const storage = getBootstrapStorage()
	await storage.set({ ...(await storage.get()), reloadRequested: false }, true)
}

export async function clearDeveloperModeBootstrap(): Promise<void> {
	const storage = getBootstrapStorage()
	if ((await storage.exists()) && !(await storage.delete()))
		throw new Error('Temporary migration state could not be cleared.')
}
