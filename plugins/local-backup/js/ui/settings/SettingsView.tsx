import { ToastActionCreators } from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'
import { useEffect } from 'react'
import { ActivityIndicator, ScrollView } from 'react-native'
import { BackupContentsGroup } from './BackupContentsGroup'
import { DeveloperModeNotice, PortabilityNotes } from './SettingsNotices'
import type { BackupCounts } from '../../types'
import type { Status } from './model'

export function SettingsView({
	busy,
	developerModeEnabled,
	status,
	counts,
	inventoryError,
	limitations,
	onExport,
	onImport,
	onCheckDeveloperMode,
}: {
	busy: boolean
	developerModeEnabled: boolean
	status: Status | null
	counts: BackupCounts | null
	inventoryError: string | null
	limitations: string[]
	onExport: () => void
	onImport: () => void
	onCheckDeveloperMode: () => void
}) {
	const { Stack, TableRow, TableRowGroup, Text } = Design
	const exporting = busy && status?.operation === 'export'
	const importing =
		busy && (status?.operation === 'import' || status?.operation === 'restore')
	const checking = busy && status?.operation === 'developer-mode'

	useEffect(() => {
		if (!status || busy) return
		ToastActionCreators.open('LOCAL_BACKUP_OPERATION_STATUS', {
			text: [status.message, ...(status.details ?? [])].join('\n'),
			variant: status.error ? 'critical' : 'success',
		})
	}, [busy, status])

	return (
		<ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>
			<Stack spacing={16}>
				{!developerModeEnabled ? (
					<DeveloperModeNotice
						checking={checking}
						onCheck={onCheckDeveloperMode}
					/>
				) : null}
				<PortabilityNotes title="Backup notes" notes={limitations} />
				{inventoryError ? (
					<Text variant="body-xs/normal" accessibilityRole="alert">
						Inventory unavailable: {inventoryError}
					</Text>
				) : null}

				<TableRowGroup title="Local backup">
					<TableRow
						label="Export backup"
						subLabel={
							exporting
								? status?.message
								: 'Choose what to include in a local ZIP'
						}
						icon={exporting ? <ActivityIndicator size="small" /> : undefined}
						trailing={<TableRow.Arrow />}
						disabled={busy || !developerModeEnabled}
						onPress={onExport}
					/>
					<TableRow
						label="Import backup"
						subLabel={
							importing
								? status?.message
								: 'Choose a ZIP, then choose what to restore'
						}
						icon={importing ? <ActivityIndicator size="small" /> : undefined}
						trailing={<TableRow.Arrow />}
						disabled={busy || !developerModeEnabled}
						onPress={onImport}
					/>
				</TableRowGroup>

				{developerModeEnabled ? <BackupContentsGroup counts={counts} /> : null}
			</Stack>
		</ScrollView>
	)
}
