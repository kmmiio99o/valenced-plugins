import { AlertActionCreators } from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'
import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { BackupSelectionRows } from './BackupSelectionRows'
import { countBackup } from './settings/model'
import { PortabilityNotes } from './settings/SettingsNotices'
import type { BackupSelection, LocalBackup } from '../types'

type Props = {
	mode: 'import' | 'export'
	backup: LocalBackup
	onComplete: (selection: BackupSelection) => void
	onCancel?: () => void
}

export function openBackupSelectionModal(options: Props) {
	const key =
		options.mode === 'import'
			? 'LOCAL_BACKUP_IMPORT_SELECTION'
			: 'LOCAL_BACKUP_EXPORT_SELECTION'
	const completed = { current: false }
	AlertActionCreators.openAlert(
		key,
		<BackupSelectionModal {...options} alertKey={key} completed={completed} />,
		() => {
			if (!completed.current) options.onCancel?.()
		},
	)
}

function BackupSelectionModal({
	mode,
	backup,
	onComplete,
	onCancel,
	alertKey,
	completed,
}: Props & { alertKey: string; completed: { current: boolean } }) {
	const [selected, setSelected] = useState<BackupSelection>({
		plugins: true,
		themes: true,
		repositories: true,
		icons: true,
		emojis: true,
		fonts: true,
		experiments: true,
	})
	const { AlertActionButton, AlertModal, Card, Stack, Text } = Design
	const counts = countBackup(backup)
	const total =
		counts.plugins +
		counts.repositories +
		counts.themes +
		counts.icons +
		counts.emojis +
		counts.fonts +
		counts.experiments
	const selectedCount =
		(selected.plugins ? counts.plugins : 0) +
		(selected.repositories ? counts.repositories : 0) +
		(selected.themes ? counts.themes : 0) +
		(selected.icons ? counts.icons : 0) +
		(selected.emojis ? counts.emojis : 0) +
		(selected.fonts ? counts.fonts : 0) +
		(selected.experiments ? counts.experiments : 0)

	const action = mode === 'import' ? 'Import' : 'Export'
	const actionLabel =
		selectedCount === 1
			? `${action} 1 selected item`
			: `${action} ${selectedCount} selected items`

	return (
		<AlertModal
			title={mode === 'import' ? 'Import local backup' : 'Export local backup'}
			content={
				<Text variant="text-sm/normal">
					{mode === 'import'
						? `Choose what to restore. ${selectedCount} of ${total} items selected.`
						: `Choose what to include in the ZIP. Plugin settings may contain private values. ${selectedCount} of ${total} items selected.`}
				</Text>
			}
			extraContent={
				<View>
					{mode === 'import' ? (
						<Card variant="secondary" style={{ padding: 12 }}>
							<Text variant="text-sm/normal">
								Repositories are enabled temporarily while plugins install.
								Existing repository enabled states are restored when the import
								finishes.
							</Text>
						</Card>
					) : null}
					<PortabilityNotes
						title={
							mode === 'import' ? 'Review before importing' : 'Backup notes'
						}
						notes={backup.limitations}
					/>
					<ScrollView style={{ maxHeight: 360 }}>
						<BackupSelectionRows
							backup={backup}
							selected={selected}
							onChange={setSelected}
						/>
					</ScrollView>
				</View>
			}
			actions={
				<Stack direction="horizontal" spacing={8}>
					<AlertActionButton
						text="Cancel"
						variant="secondary"
						onPress={() => {
							completed.current = true
							AlertActionCreators.dismissAlert(alertKey)
							onCancel?.()
						}}
					/>
					<AlertActionButton
						variant="primary"
						text={actionLabel}
						disabled={selectedCount === 0}
						onPress={() => {
							completed.current = true
							AlertActionCreators.dismissAlert(alertKey)
							onComplete(selected)
						}}
					/>
				</Stack>
			}
		/>
	)
}
