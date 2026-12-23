import { saveBackupArchive } from '../../native'
import { backgroundSourcePath, createBackup } from '../../sync'
import { isDeveloperModeEnabled } from '../../sync/registry'
import { selectBackup } from '../../sync/select-backup'
import { openBackupSelectionModal } from '../BackupSelectionModal'
import { errorMessage } from './model'
import type { PluginApi } from '@valenced/plugins/types'
import type { BackupSelection, LocalBackup } from '../../types'
import type { Status } from './model'

export function createBackupExportActions({
	api,
	busy,
	setBusy,
	setDeveloperModeEnabled,
	setInventoryError,
	setStatus,
	updateInventory,
}: {
	api: PluginApi
	busy: boolean
	setBusy: (busy: boolean) => void
	setDeveloperModeEnabled: (enabled: boolean) => void
	setInventoryError: (error: string | null) => void
	setStatus: (status: Status | null) => void
	updateInventory: (backup: LocalBackup) => Promise<void>
}) {
	let exporting = false

	const handleCheckDeveloperMode = async () => {
		const enabled = isDeveloperModeEnabled(api)
		setDeveloperModeEnabled(enabled)
		if (!enabled) return
		setBusy(true)
		setStatus({
			message: 'Checking backup access…',
			operation: 'developer-mode',
		})
		try {
			await updateInventory(await createBackup(api))
			setStatus(null)
		} catch (error) {
			setInventoryError(errorMessage(error))
			setStatus(null)
		} finally {
			setBusy(false)
		}
	}

	const saveSelectedBackup = async (
		backup: LocalBackup,
		selection: BackupSelection,
	) => {
		if (exporting) return
		if (!isDeveloperModeEnabled(api)) {
			setDeveloperModeEnabled(false)
			setStatus({
				message: 'Enable Developer Mode to use Local Backup.',
				error: true,
			})
			return
		}
		exporting = true
		setBusy(true)
		setStatus({
			message: 'Preparing a local backup…',
			operation: 'export',
		})
		try {
			const selectedBackup = selectBackup(backup, selection)
			const date = new Date().toISOString().slice(0, 10)
			const saved = await saveBackupArchive(
				`valenced-backup-${date}.zip`,
				JSON.stringify(selectedBackup, null, 2),
				selection.themes ? backgroundSourcePath(api) : null,
			)
			setStatus(
				saved
					? {
							message: 'Backup ZIP exported to the selected file.',
							details: selectedBackup.limitations,
						}
					: null,
			)
		} catch (error) {
			setStatus({
				message: `Export failed: ${errorMessage(error)}`,
				error: true,
			})
		} finally {
			exporting = false
			setBusy(false)
		}
	}

	const handleExport = async () => {
		if (busy) return
		if (!isDeveloperModeEnabled(api)) {
			setDeveloperModeEnabled(false)
			setStatus({
				message: 'Enable Developer Mode to use Local Backup.',
				error: true,
			})
			return
		}
		setBusy(true)
		setStatus({
			message: 'Preparing backup options…',
			operation: 'export',
		})
		try {
			const backup = await createBackup(api)
			await updateInventory(backup)
			setStatus(null)
			openBackupSelectionModal({
				mode: 'export',
				backup,
				onComplete: selection => {
					void saveSelectedBackup(backup, selection)
				},
			})
		} catch (error) {
			setStatus({
				message: `Export failed: ${errorMessage(error)}`,
				error: true,
			})
		} finally {
			setBusy(false)
		}
	}

	return { handleCheckDeveloperMode, handleExport }
}
