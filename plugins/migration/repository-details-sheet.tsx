import { Tokens } from '@valenced/discord/common/tokens'
import { Design } from '@valenced/discord/design'
import { BottomSheet as Gorhom } from '@valenced/externals/gorhom'
import { View } from 'react-native'
import { NEW_REPOSITORY_URL, OLD_REPOSITORY_URL } from './types'
import type { MigrationActionSheetActions } from './types'

const {
	ActionSheet,
	BottomSheetTitleHeader,
	Card,
	TableRow,
	TableRowGroup,
	Text,
} = Design
const { BottomSheetScrollView } = Gorhom

function RepositoryDetailsActionSheet({
	oldRepositoryConfigured,
}: {
	oldRepositoryConfigured: boolean
}) {
	return (
		<ActionSheet
			scrollable
			showGradient
			header={
				<BottomSheetTitleHeader
					title="Repository changes"
					subtitle="What the migration changes about plugin sources."
				/>
			}
		>
			<BottomSheetScrollView
				contentContainerStyle={{
					paddingTop: Tokens.default.space.PX_8,
					paddingBottom: Tokens.default.space.PX_16,
					gap: Tokens.default.space.PX_16,
				}}
			>
				<TableRowGroup title="New repository">
					<TableRow label="Source" subLabel={NEW_REPOSITORY_URL} />
					<TableRow
						label="Action"
						subLabel="Add or enable the source, then refresh its index."
					/>
				</TableRowGroup>

				<TableRowGroup title="Old repository">
					<TableRow
						label="Source"
						subLabel={
							oldRepositoryConfigured
								? OLD_REPOSITORY_URL
								: 'Not currently configured'
						}
					/>
				</TableRowGroup>

				<Card
					variant="secondary"
					style={{ padding: Tokens.default.space.PX_16 }}
				>
					<View style={{ gap: Tokens.default.space.PX_8 }}>
						<Text variant="body-sm/semibold" color="text-default">
							Removal condition
						</Text>
						<Text variant="body-sm/normal" color="text-muted">
							{oldRepositoryConfigured
								? 'The old source is removed only if no other installed plugin still uses it. Otherwise it remains configured.'
								: 'The old source is not configured, so there is nothing to remove.'}
						</Text>
					</View>
				</Card>
			</BottomSheetScrollView>
		</ActionSheet>
	)
}

export function openRepositoryMigrationDetails(
	actionSheetActions: MigrationActionSheetActions,
	oldRepositoryConfigured: boolean,
): void {
	actionSheetActions.openLazy(
		Promise.resolve({
			default: () => (
				<RepositoryDetailsActionSheet
					oldRepositoryConfigured={oldRepositoryConfigured}
				/>
			),
		}),
		'zaveqo-plugin-migration-repository-details',
		{},
		'stack',
	)
}
