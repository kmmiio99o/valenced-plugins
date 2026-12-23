import { SettingsView } from './settings/SettingsView'
import { useBackupActions } from './settings/useBackupActions'
import type { PluginApi } from '@valenced/plugins/types'

export default function Settings({ api }: { api: PluginApi }) {
	const actions = useBackupActions(api)
	return (
		<SettingsView
			busy={actions.busy}
			developerModeEnabled={actions.developerModeEnabled}
			status={actions.status}
			counts={actions.counts}
			inventoryError={actions.inventoryError}
			limitations={actions.limitations}
			onExport={actions.handleExport}
			onImport={actions.handleImport}
			onCheckDeveloperMode={actions.handleCheckDeveloperMode}
		/>
	)
}
