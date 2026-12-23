import Page from '@valenced/components/Page'
import TableRowAssetIcon from '@valenced/components/TableRowAssetIcon'
import { Design } from '@valenced/discord/design'
import { ReactNavigationNative } from '@valenced/externals/react-navigation'
import { ScrollView } from 'react-native'
import { FEATURES } from './featureCatalog'
import ProfileHeader from './ProfileHeader'
import type { PluginApi } from '@valenced/plugins/types'
import type { Settings } from './types'

type Props = { api: PluginApi<{ jsonStorage: Settings }> }

export default function SettingsPage({ api }: Props) {
	const { TableRow, TableRowGroup, Text } = Design
	const navigation = ReactNavigationNative.useNavigation() as {
		navigate(route: string): void
	}

	return (
		<ScrollView>
			<Page>
				<ProfileHeader />
				<TableRowGroup title="Features">
					{FEATURES.map(feature => (
						<TableRow
							key={feature.id}
							label={feature.title}
							subLabel={feature.description}
							icon={<TableRowAssetIcon name={feature.icon} />}
							trailing={<TableRow.Arrow />}
							onPress={() => navigation.navigate(feature.route)}
						/>
					))}
				</TableRowGroup>
				<Text
					variant="body-sm/semibold"
					color="text-muted"
					style={{ paddingVertical: 16, textAlign: 'center' }}
				>
					Version {api.plugin.manifest.version.nums.join('.')}
				</Text>
			</Page>
		</ScrollView>
	)
}
