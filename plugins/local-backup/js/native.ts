import { callNativeMethod } from '@valenced/modules/native'
import type { BackupArchiveFiles, BackupArchiveImport } from './types'

export function saveBackupArchive(
	fileName: string,
	contents: string,
	backgroundPath: string | null,
) {
	return callNativeMethod('dev.zaveqo.local-backup.saveBackupArchive', [
		fileName,
		contents,
		backgroundPath,
	])
}

export function pickBackupArchive() {
	return callNativeMethod('dev.zaveqo.local-backup.pickBackupArchive', [])
}

export function applyBackupArchive(
	token: string,
	pluginIds: string[],
	pluginDataIds: string[],
	includeBackground: boolean,
) {
	return callNativeMethod('dev.zaveqo.local-backup.applyBackupArchive', [
		token,
		pluginIds,
		pluginDataIds,
		includeBackground,
	])
}

export function restorePluginUpdatePreferences(
	token: string,
	pluginIds: string[],
) {
	return callNativeMethod(
		'dev.zaveqo.local-backup.restorePluginUpdatePreferences',
		[token, pluginIds],
	)
}

export function finishBackupArchive(token: string) {
	return callNativeMethod('dev.zaveqo.local-backup.finishBackupArchive', [
		token,
	])
}

declare module '@valenced/modules/native' {
	interface NativeMethods {
		'dev.zaveqo.local-backup.saveBackupArchive': [
			[fileName: string, contents: string, backgroundPath: string | null],
			boolean,
		]
		'dev.zaveqo.local-backup.pickBackupArchive': [
			[],
			BackupArchiveImport | null,
		]
		'dev.zaveqo.local-backup.applyBackupArchive': [
			[
				token: string,
				pluginIds: string[],
				pluginDataIds: string[],
				includeBackground: boolean,
			],
			BackupArchiveFiles,
		]
		'dev.zaveqo.local-backup.restorePluginUpdatePreferences': [
			[token: string, pluginIds: string[]],
			string[],
		]
		'dev.zaveqo.local-backup.finishBackupArchive': [[token: string], null]
		'valenced.themes.importBackground': [[uri: string], string]
		'valenced.plugins.setEnabled': [
			[id: string, enabled: boolean, requiredByUser: boolean],
			null,
		]
	}
}
