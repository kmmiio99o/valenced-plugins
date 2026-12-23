import type { BackupCounts, LocalBackup, RestoreReport } from '../../types'

export type Status = {
	message: string
	details?: string[]
	error?: boolean
	operation?: 'import' | 'restore' | 'export' | 'developer-mode'
}

export function countBackup(backup: LocalBackup): BackupCounts {
	return {
		plugins: Object.keys(backup.plugins).length,
		enabledPlugins: Object.values(backup.plugins).filter(
			plugin => plugin.enabled,
		).length,
		repositories: backup.repositories.length,
		themes: Number(
			backup.appearance.themes.colors !== null ||
				backup.appearance.themes.background !== null,
		),
		icons: Number(backup.appearance.icons !== null),
		emojis: Number(backup.appearance.emojis !== null),
		fonts: backup.appearance.fonts
			? Object.keys(backup.appearance.fonts.families).length
			: 0,
		experiments: Object.keys(backup.experiments).length,
	}
}

export function restoreSummary(report: RestoreReport): string {
	const { counts } = report
	const items = [
		counts.plugins &&
			`${counts.plugins} plugins (${counts.enabledPlugins} enabled)`,
		counts.repositories && `${counts.repositories} repositories`,
		counts.themes && `${counts.themes} theme selection`,
		counts.icons && 'icon pack',
		counts.emojis && 'emoji pack',
		counts.fonts && `${counts.fonts} font families`,
		counts.experiments && `${counts.experiments} experiment overrides`,
	].filter(Boolean)
	return items.length
		? `Restored ${items.join(', ')}.`
		: 'No items were selected.'
}

export function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error)
}
