package dev.zaveqo.cloudsync

import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.File
import java.io.InputStream
import java.util.zip.ZipInputStream

internal object BackupArchiveReader {
	fun read(input: InputStream, sessionDir: File): String {
		sessionDir.deleteRecursively()
		check(sessionDir.mkdirs()) { "Unable to create backup staging directory" }
		val seen = mutableSetOf<String>()
		var totalBytes = 0L
		var backupContents: String? = null
		var entryCount = 0
		ZipInputStream(BufferedInputStream(input)).use { zip ->
			while (true) {
				val entry = zip.nextEntry ?: break
				require(++entryCount <= BackupArchive.MAX_ARCHIVE_ENTRIES) {
					"Backup ZIP contains too many entries"
				}
				val name = entry.name.removeSuffix("/")
				require(BackupArchive.isSafeArchivePath(name)) {
					"Unsafe ZIP entry path: ${entry.name}"
				}
				require(seen.add(name)) { "Duplicate ZIP entry: $name" }
				val allowed = name == BackupArchive.BACKUP_ENTRY ||
					name == BackupArchive.BACKGROUND_ENTRY ||
					name.startsWith("plugins/") &&
						(name.split('/').size >= 3 || entry.isDirectory) ||
					name.startsWith("plugin-data/") &&
						name.split('/').size >= 3 && !entry.isDirectory
				require(allowed) { "Unsupported ZIP entry: $name" }
				val output = File(sessionDir, name).canonicalFile
				require(output.path.startsWith(sessionDir.canonicalPath + File.separator)) {
					"ZIP entry escapes the staging directory: $name"
				}
				if (entry.isDirectory) {
					require(name == "plugins" || name.startsWith("plugins/")) {
						"Unexpected ZIP directory: $name"
					}
					check(output.mkdirs() || output.isDirectory) {
						"Unable to stage ZIP directory: $name"
					}
					zip.closeEntry()
					continue
				}
				output.parentFile?.let { check(it.mkdirs() || it.isDirectory) }
				var entryBytes = 0L
				output.outputStream().buffered().use { sink ->
					val buffer = ByteArray(8192)
					while (true) {
						val read = zip.read(buffer)
						if (read < 0) break
						val maxEntryBytes =
							if (name == BackupArchive.BACKUP_ENTRY) {
								BackupArchive.MAX_BACKUP_JSON_BYTES
							} else {
								BackupArchive.MAX_ARCHIVE_ENTRY_BYTES
							}
						require(
							read.toLong() <= maxEntryBytes - entryBytes &&
								read.toLong() <= BackupArchive.MAX_ARCHIVE_BYTES - totalBytes,
						) { "Backup ZIP expands beyond the supported size" }
						entryBytes += read
						totalBytes += read
						sink.write(buffer, 0, read)
					}
				}
				if (name == BackupArchive.BACKUP_ENTRY) {
					backupContents = output.readText(Charsets.UTF_8)
				}
				zip.closeEntry()
			}
		}

		val contents = checkNotNull(backupContents) { "Backup ZIP is missing backup.json" }
		val backup = JSONObject(contents)
		BackupArchive.validateBackupHeader(backup)
		val declaredPlugins = BackupArchive.embeddedPluginIds(backup)
		val declaredPluginData = BackupArchive.pluginDataEntries(backup)
		val archivedPlugins = seen.mapNotNull { name ->
			name.takeIf { it.startsWith("plugins/") }?.split('/')?.getOrNull(1)
		}.toSet()
		val archivedPluginData = seen.filter { it.startsWith("plugin-data/") }.toSet()
		require(archivedPlugins == declaredPlugins.toSet()) {
			"Backup ZIP plugin files do not match backup.json"
		}
		require(archivedPluginData == declaredPluginData) {
			"Backup ZIP plugin data does not match backup.json"
		}
		for (id in declaredPlugins) {
			BackupArchive.validateEmbeddedPlugin(
				File(sessionDir, "plugins/$id"),
				id,
				backup.getJSONObject("plugins").getJSONObject(id),
			)
		}
		require(
			File(sessionDir, BackupArchive.BACKGROUND_ENTRY).isFile ==
				BackupArchive.hasBackground(backup),
		) {
			"Backup ZIP background image does not match backup.json"
		}
		return contents
	}
}
