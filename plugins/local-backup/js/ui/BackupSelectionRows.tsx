import { Design } from '@valenced/discord/design'
import { countBackup } from './settings/model'
import type { BackupSelection, LocalBackup } from '../types'

export function BackupSelectionRows({
	backup,
	selected,
	onChange,
}: {
	backup: LocalBackup
	selected: BackupSelection
	onChange: (selection: BackupSelection) => void
}) {
	const { TableRowGroup, TableSwitchRow } = Design
	const counts = countBackup(backup)
	const groups = [
		{
			title: 'Plugins and sources',
			rows: [
				{
					key: 'plugins',
					label: 'Plugins & settings',
					subLabel: `${counts.plugins} plugins, ${counts.enabledPlugins} enabled`,
				},
				{
					key: 'repositories',
					label: 'Repositories',
					subLabel: `${counts.repositories} repositories`,
				},
			],
		},
		{
			title: 'Appearance',
			rows: [
				{
					key: 'themes',
					label: 'Themes',
					subLabel: `${counts.themes} selected theme or background`,
				},
				{
					key: 'icons',
					label: 'Icon pack',
					subLabel: `${counts.icons} selected`,
				},
				{
					key: 'emojis',
					label: 'Emoji pack',
					subLabel: `${counts.emojis} selected`,
				},
				{
					key: 'fonts',
					label: 'Fonts',
					subLabel: `${counts.fonts} font families`,
				},
			],
		},
		{
			title: 'Other',
			rows: [
				{
					key: 'experiments',
					label: 'Discord experiments',
					subLabel: `${counts.experiments} overrides`,
				},
			],
		},
	] satisfies {
		title: string
		rows: {
			key: keyof BackupSelection
			label: string
			subLabel: string
		}[]
	}[]

	return (
		<>
			{groups.map(group => (
				<TableRowGroup key={group.title} title={group.title}>
					{group.rows.map(({ key, label, subLabel }) => (
						<TableSwitchRow
							key={key}
							label={label}
							subLabel={subLabel}
							value={selected[key]}
							onValueChange={(value: boolean) =>
								onChange({ ...selected, [key]: value })
							}
						/>
					))}
				</TableRowGroup>
			))}
		</>
	)
}
