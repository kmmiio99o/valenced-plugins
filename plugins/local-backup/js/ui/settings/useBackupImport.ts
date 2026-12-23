import { useCallback } from 'react'
import { finishBackupArchive, pickBackupArchive } from '../../native'
import { validateBackup } from '../../sync'
import { openBackupSelectionModal } from '../BackupSelectionModal'
import { errorMessage } from './model'
import type { BackupSelection, LocalBackup } from '../../types'
import type { Status } from './model'

export function useBackupImport(
	busy: boolean,
	setBusy: (busy: boolean) => void,
	setStatus: (status: Status | null) => void,
	handleRestore: (
		backup: LocalBackup,
		selection: BackupSelection,
		archiveToken: string,
	) => Promise<void>,
) {
	return useCallback(async () => {
		if (busy) return
		setBusy(true)
		setStatus({
			message: 'Choose a local backup file…',
			operation: 'import',
		})
		let importedArchive: Awaited<ReturnType<typeof pickBackupArchive>> = null
		try {
			importedArchive = await pickBackupArchive()
			if (importedArchive === null) {
				setStatus(null)
				return
			}
			const backup = validateBackup(JSON.parse(importedArchive.contents))
			const archiveToken = importedArchive.token
			setStatus(null)
			openBackupSelectionModal({
				mode: 'import',
				backup,
				onComplete: selection => {
					void handleRestore(backup, selection, archiveToken)
				},
				onCancel: () => {
					void finishBackupArchive(archiveToken).then(
						() => setStatus(null),
						error => {
							setStatus({
								message: `Import cleanup failed: ${errorMessage(error)}`,
								error: true,
							})
						},
					)
				},
			})
			importedArchive = null
		} catch (error) {
			if (importedArchive) await finishBackupArchive(importedArchive.token)
			setStatus({
				message: `Import failed: ${errorMessage(error)}`,
				error: true,
			})
		} finally {
			setBusy(false)
		}
	}, [busy, handleRestore, setBusy, setStatus])
}
