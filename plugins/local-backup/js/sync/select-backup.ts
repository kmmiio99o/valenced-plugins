import type { BackupSelection, LocalBackup } from '../types'

export function selectBackup(
	backup: LocalBackup,
	selected: BackupSelection,
): LocalBackup {
	return {
		...backup,
		plugins: selected.plugins ? backup.plugins : {},
		repositories: selected.repositories ? backup.repositories : [],
		appearance: {
			themes: selected.themes
				? backup.appearance.themes
				: { colors: null, background: null },
			fonts: selected.fonts ? backup.appearance.fonts : null,
			icons: selected.icons ? backup.appearance.icons : null,
			emojis: selected.emojis ? backup.appearance.emojis : null,
		},
		experiments: selected.experiments ? backup.experiments : {},
	}
}
