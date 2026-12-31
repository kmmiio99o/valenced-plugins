import { Tokens } from '@valenced/discord/common/tokens'
import { Design } from '@valenced/discord/design'
import { BottomSheet as Gorhom } from '@valenced/externals/gorhom'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { getPluginStorage } from './api'
import type {
	MigrationActionSheetActions,
	MigrationApis,
	RegisteredPlugin,
} from './types'

const {
	ActionSheet,
	BottomSheetTitleHeader,
	Card,
	TableRow,
	TableRowGroup,
	Text,
} = Design
const { BottomSheetScrollView } = Gorhom

export interface PluginMigrationDetails {
	actionSheetActions: MigrationActionSheetActions
	apis: MigrationApis
	plugin: RegisteredPlugin
	name: string
	oldId: string
	newId: string
	kind: 'move' | 'refresh'
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function PluginMigrationDetailsActionSheet({
	apis,
	plugin,
	name,
	oldId,
	newId,
	kind,
}: PluginMigrationDetails) {
	const [fields, setFields] = useState<string[] | null>(null)
	const [storageError, setStorageError] = useState<string | null>(null)
	const enabled = apis.internal.isPluginEnabledInActiveSlot(plugin)
	const held = apis.internal.getInternalPluginMeta(plugin).source?.held ?? false

	useEffect(() => {
		let active = true
		void (async () => {
			const storage = getPluginStorage(plugin, oldId)
			if (!(await storage.exists())) {
				if (active) setFields([])
				return
			}

			const savedData: unknown = await storage.get()
			if (!isRecord(savedData))
				throw new Error('Saved plugin data is not a JSON object.')
			if (active) setFields(Object.keys(savedData))
		})().catch(error => {
			if (active)
				setStorageError(error instanceof Error ? error.message : String(error))
		})

		return () => {
			active = false
		}
	}, [oldId, plugin])

	return (
		<ActionSheet
			scrollable
			showGradient
			header={
				<BottomSheetTitleHeader title={name} subtitle="Migration details" />
			}
		>
			<BottomSheetScrollView
				contentContainerStyle={{
					paddingTop: Tokens.default.space.PX_8,
					paddingBottom: Tokens.default.space.PX_16,
					gap: Tokens.default.space.PX_16,
				}}
			>
				<Card
					variant="secondary"
					style={{ padding: Tokens.default.space.PX_16 }}
				>
					<View style={{ gap: Tokens.default.space.PX_8 }}>
						<Text variant="body-sm/semibold" color="text-default">
							{kind === 'move'
								? 'Data copied to the new ID'
								: 'Updated in place'}
						</Text>
						<Text variant="body-sm/normal" color="text-muted">
							{kind === 'move'
								? 'Saved JSON data is copied unchanged before the old plugin ID is removed. The saved field names are listed below; values are not shown.'
								: 'The plugin keeps the same ID and saved JSON storage. Its settings are not copied or removed.'}
						</Text>
					</View>
				</Card>

				<TableRowGroup title="Plugin IDs">
					<TableRow label="Current ID" subLabel={oldId} />
					<TableRow label="After migration" subLabel={newId} />
				</TableRowGroup>

				<TableRowGroup title="Saved JSON fields">
					{storageError ? (
						<TableRow
							label="Could not read saved data"
							subLabel={storageError}
						/>
					) : fields === null ? (
						<TableRow label="Reading saved data…" />
					) : fields.length > 0 ? (
						fields.map(field => <TableRow key={field} label={field} />)
					) : (
						<TableRow label="No saved JSON data found" />
					)}
				</TableRowGroup>

				<TableRowGroup title="State preserved">
					<TableRow
						label="Enabled"
						trailing={<TableRow.TrailingText text={enabled ? 'Yes' : 'No'} />}
					/>
					<TableRow
						label="Update hold"
						trailing={<TableRow.TrailingText text={held ? 'On' : 'Off'} />}
					/>
				</TableRowGroup>
			</BottomSheetScrollView>
		</ActionSheet>
	)
}

export function openPluginMigrationDetails(
	details: PluginMigrationDetails,
): void {
	details.actionSheetActions.openLazy(
		Promise.resolve({
			default: () => <PluginMigrationDetailsActionSheet {...details} />,
		}),
		`zaveqo-plugin-migration-details-${details.oldId}`,
		{},
		'stack',
	)
}
