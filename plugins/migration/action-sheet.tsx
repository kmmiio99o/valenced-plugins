import { Tokens } from '@valenced/discord/common/tokens'
import { Design } from '@valenced/discord/design'
import { BottomSheet as Gorhom } from '@valenced/externals/gorhom'
import { useState } from 'react'
import { View } from 'react-native'
import { AuthorMessage } from './author-message'
import { openPluginMigrationDetails } from './plugin-details-sheet'
import { openRepositoryMigrationDetails } from './repository-details-sheet'
import type {
	LegacyPlugin,
	MigrationActionSheetActions,
	MigrationApis,
	SameIdPlugin,
} from './types'

const {
	ActionSheet,
	BottomSheetTitleHeader,
	Button,
	Card,
	TableRow,
	TableRowGroup,
	Text,
} = Design
const { BottomSheetScrollView } = Gorhom

interface MigrationActionSheetProps {
	apis: MigrationApis
	actionSheetActions: MigrationActionSheetActions
	oldRepositoryConfigured: boolean
	legacyPlugins: LegacyPlugin[]
	sameIdPlugins: SameIdPlugin[]
	onMigrate(): void
}

function openLegacyDetails(
	actionSheetActions: MigrationActionSheetActions,
	apis: MigrationApis,
	plugin: LegacyPlugin,
): void {
	openPluginMigrationDetails({
		actionSheetActions,
		apis,
		plugin: plugin.plugin,
		name: plugin.mapping.name,
		oldId: plugin.mapping.oldId,
		newId: plugin.mapping.newId,
		kind: 'move',
	})
}

function openSameIdDetails(
	actionSheetActions: MigrationActionSheetActions,
	apis: MigrationApis,
	plugin: SameIdPlugin,
): void {
	openPluginMigrationDetails({
		actionSheetActions,
		apis,
		plugin: plugin.plugin,
		name: plugin.name,
		oldId: plugin.id,
		newId: plugin.id,
		kind: 'refresh',
	})
}

export default function MigrationActionSheet({
	apis,
	actionSheetActions,
	oldRepositoryConfigured,
	legacyPlugins,
	sameIdPlugins,
	onMigrate,
}: MigrationActionSheetProps) {
	const hasPluginChanges = legacyPlugins.length > 0 || sameIdPlugins.length > 0
	const [footerHeight, setFooterHeight] = useState(Tokens.default.space.PX_16)

	return (
		<ActionSheet
			scrollable
			showGradient
			header={
				<BottomSheetTitleHeader
					title="Plugin migration"
					subtitle="Review what will change before moving to Zaveqo."
				/>
			}
			footer={
				<View
					onLayout={event => setFooterHeight(event.nativeEvent.layout.height)}
					style={{
						paddingHorizontal: Tokens.default.space.PX_16,
						paddingBottom: Tokens.default.space.PX_16,
					}}
				>
					<Button
						variant="primary"
						size="lg"
						text={hasPluginChanges ? 'Migrate plugins' : 'Update repository'}
						grow
						onPress={onMigrate}
					/>
				</View>
			}
		>
			<BottomSheetScrollView
				keyboardShouldPersistTaps="handled"
				contentContainerStyle={{
					paddingTop: Tokens.default.space.PX_8,
					paddingBottom: footerHeight + Tokens.default.space.PX_8,
					gap: Tokens.default.space.PX_16,
				}}
			>
				<Card
					variant="secondary"
					style={{ padding: Tokens.default.space.PX_16 }}
				>
					<View style={{ gap: Tokens.default.space.PX_12 }}>
						<AuthorMessage />
						<Text variant="body-md/normal" color="text-default">
							I'm moving my plugins to a new repository and ID namespace. This
							one-time move keeps installed plugins current without losing their
							saved data.
						</Text>
					</View>
				</Card>

				{legacyPlugins.length > 0 ? (
					<TableRowGroup title={`Plugin IDs to move (${legacyPlugins.length})`}>
						{legacyPlugins.map(plugin => (
							<TableRow
								key={plugin.mapping.oldId}
								label={plugin.mapping.name}
								subLabel={`${plugin.mapping.oldId} → ${plugin.mapping.newId}`}
								trailing={<TableRow.Arrow />}
								onPress={() =>
									openLegacyDetails(actionSheetActions, apis, plugin)
								}
							/>
						))}
					</TableRowGroup>
				) : null}

				{sameIdPlugins.length > 0 ? (
					<TableRowGroup
						title={`Plugins to refresh in place (${sameIdPlugins.length})`}
					>
						{sameIdPlugins.map(plugin => (
							<TableRow
								key={plugin.id}
								label={plugin.name}
								subLabel={`${plugin.id} keeps its ID`}
								trailing={<TableRow.Arrow />}
								onPress={() =>
									openSameIdDetails(actionSheetActions, apis, plugin)
								}
							/>
						))}
					</TableRowGroup>
				) : null}

				<TableRowGroup title="Repository">
					<TableRow
						label="Repository changes"
						subLabel="Review the new source and old-source removal condition."
						trailing={<TableRow.Arrow />}
						onPress={() =>
							openRepositoryMigrationDetails(
								actionSheetActions,
								oldRepositoryConfigured,
							)
						}
					/>
				</TableRowGroup>

				<Card
					variant="secondary"
					style={{ padding: Tokens.default.space.PX_16 }}
				>
					<View style={{ gap: Tokens.default.space.PX_8 }}>
						<Text variant="body-sm/semibold" color="text-default">
							Developer Mode
						</Text>
						<Text variant="body-sm/normal" color="text-muted">
							Migration enables it and restarts Discord once. After a successful
							move, it is turned off again if it was previously off and no
							plugin still needs it. Dismissing this sheet leaves it enabled so
							the migration can be resumed.
						</Text>
					</View>
				</Card>
			</BottomSheetScrollView>
		</ActionSheet>
	)
}
