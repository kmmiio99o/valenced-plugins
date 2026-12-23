import { Design } from '@valenced/discord/design'
import type { BackupCounts } from '../../types'

export function BackupContentsGroup({
	counts,
}: {
	counts: BackupCounts | null
}) {
	const { TableRow, TableRowGroup } = Design
	return (
		<TableRowGroup title="Backup contents">
			<TableRow
				label="Plugins & settings"
				subLabel={
					counts
						? `${counts.plugins} plugins, ${counts.enabledPlugins} enabled`
						: 'Loading inventory…'
				}
			/>
			<TableRow
				label="Themes"
				subLabel={
					counts ? `${counts.themes} selected theme or background` : ' '
				}
			/>
			<TableRow
				label="Repositories"
				subLabel={counts ? `${counts.repositories} repositories` : ' '}
			/>
			<TableRow
				label="Icons, emoji & fonts"
				subLabel={
					counts
						? `${counts.icons} icon pack, ${counts.emojis} emoji pack, ${counts.fonts} font families`
						: ' '
				}
			/>
			<TableRow
				label="Discord experiments"
				subLabel={counts ? `${counts.experiments} experiment overrides` : ' '}
			/>
		</TableRowGroup>
	)
}
