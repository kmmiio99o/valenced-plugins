import { useEffect, useState } from 'react'
import { finishBackupArchive } from '../../native'
import { createBackup, restoreBackup } from '../../sync'
import { isDeveloperModeEnabled } from '../../sync/registry'
import { createBackupExportActions } from './backupExportActions'
import { countBackup, errorMessage, restoreSummary } from './model'
import { useBackupImport } from './useBackupImport'
import type { PluginApi } from '@valenced/plugins/types'
import type { BackupCounts, BackupSelection, LocalBackup } from '../../types'
import type { Status } from './model'

export function useBackupActions(api: PluginApi) {
	const [busy, setBusy] = useState(false)
	const [developerModeEnabled, setDeveloperModeEnabled] = useState(() =>
		isDeveloperModeEnabled(api),
	)
	const [status, setStatus] = useState<Status | null>(null)
	const [counts, setCounts] = useState<BackupCounts | null>(null)
	const [inventoryError, setInventoryError] = useState<string | null>(null)
	const [limitations, setLimitations] = useState<string[]>([])

	useEffect(() => {
		let current = true
		const enabled = isDeveloperModeEnabled(api)
		setDeveloperModeEnabled(enabled)
		if (!enabled) {
			setCounts(null)
			setLimitations([])
			setInventoryError(null)
			return () => {
				current = false
			}
		}
		void createBackup(api).then(
			backup => {
				if (!current) return
				setCounts(countBackup(backup))
				setLimitations(backup.limitations)
				setInventoryError(null)
			},
			error => {
				if (current) setInventoryError(errorMessage(error))
			},
		)
		return () => {
			current = false
		}
	}, [api])

	const updateInventory = async (backup: LocalBackup) => {
		setCounts(countBackup(backup))
		setLimitations(backup.limitations)
		setInventoryError(null)
	}

	const { handleCheckDeveloperMode, handleExport } = createBackupExportActions({
		api,
		busy,
		setBusy,
		setDeveloperModeEnabled,
		setInventoryError,
		setStatus,
		updateInventory,
	})

	const handleRestore = async (
		backup: LocalBackup,
		selection: BackupSelection,
		archiveToken: string,
	) => {
		if (!isDeveloperModeEnabled(api)) {
			setDeveloperModeEnabled(false)
			try {
				await finishBackupArchive(archiveToken)
				setStatus({
					message: 'Enable Developer Mode to use Local Backup.',
					error: true,
				})
			} catch (error) {
				setStatus({
					message: `Enable Developer Mode to use Local Backup. Archive cleanup failed: ${errorMessage(error)}`,
					error: true,
				})
			}
			return
		}
		setBusy(true)
		setStatus({
			message: 'Restoring selected items…',
			operation: 'restore',
		})
		try {
			const report = await restoreBackup(api, backup, selection, archiveToken)
			setStatus({
				message: restoreSummary(report),
				details: [...report.issues, ...report.notes],
				error: report.issues.length > 0,
			})
			try {
				await updateInventory(await createBackup(api))
			} catch (error) {
				setInventoryError(errorMessage(error))
			}
		} catch (error) {
			setStatus({
				message: `Restore failed: ${errorMessage(error)}`,
				error: true,
			})
		} finally {
			try {
				await finishBackupArchive(archiveToken)
			} finally {
				setBusy(false)
			}
		}
	}

	const importBackup = useBackupImport(busy, setBusy, setStatus, handleRestore)
	const handleImport = async () => {
		if (!isDeveloperModeEnabled(api)) {
			setDeveloperModeEnabled(false)
			setStatus({
				message: 'Enable Developer Mode to use Local Backup.',
				error: true,
			})
			return
		}
		await importBackup()
	}

	return {
		busy,
		developerModeEnabled,
		status,
		counts,
		inventoryError,
		limitations,
		handleExport,
		handleImport,
		handleCheckDeveloperMode,
	}
}
