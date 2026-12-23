package dev.zaveqo.cloudsync

import org.json.JSONObject
import java.io.File
import java.io.OutputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

internal object BackupArchiveWriter {
	private data class PluginFile(
		val id: String,
		val file: File,
		val relativePath: String,
	)

	fun write(
		output: OutputStream,
		contents: String,
		backgroundPath: String?,
		dataDir: String,
	) {
		val backup = JSONObject(contents)
		BackupArchive.validateBackupHeader(backup)
		val backupBytes = contents.toByteArray(Charsets.UTF_8)
		require(backupBytes.size <= BackupArchive.MAX_BACKUP_JSON_BYTES) {
			"Backup JSON exceeds the supported size"
		}

		var totalBytes = backupBytes.size.toLong()
		var entryCount = 1
		val distRoot = File(dataDir, "files/valenced/plugins/dist").canonicalFile
		val pluginDataFiles = BackupPluginData.files(backup, dataDir)
		for (pluginData in pluginDataFiles) {
			totalBytes = BackupArchiveOutput.reserveBytes(
				pluginData.file.length(),
				BackupArchive.MAX_ARCHIVE_ENTRY_BYTES,
				totalBytes,
			)
			require(++entryCount <= BackupArchive.MAX_ARCHIVE_ENTRIES) {
				"Backup contains too many files"
			}
		}
		val pluginFiles = buildList {
			for (id in BackupArchive.embeddedPluginIds(backup)) {
				val plugin = backup.getJSONObject("plugins").getJSONObject(id)
				val pluginDir = File(distRoot, id).canonicalFile
				require(
					pluginDir.path.startsWith(distRoot.path + File.separator) &&
						pluginDir.isDirectory,
				) { "Embedded plugin directory is missing: $id" }

				var foundManifest = false
				for (file in pluginDir.walkTopDown().filter(File::isFile)) {
					val canonical = file.canonicalFile
					require(canonical.path.startsWith(pluginDir.path + File.separator)) {
						"Plugin file escapes its package: $id"
					}
					val relative = file.relativeTo(pluginDir).invariantSeparatorsPath
					require(BackupArchive.isSafeArchivePath(relative)) {
						"Invalid plugin file path: $relative"
					}
					require(file.canRead()) { "Unable to read plugin file: $relative" }
					totalBytes = BackupArchiveOutput.reserveBytes(
						file.length(),
						BackupArchive.MAX_ARCHIVE_ENTRY_BYTES,
						totalBytes,
					)
					require(++entryCount <= BackupArchive.MAX_ARCHIVE_ENTRIES) {
						"Backup contains too many files"
					}
					if (relative == "manifest.json") foundManifest = true
					add(PluginFile(id, file, relative))
				}
				check(foundManifest) { "Sideloaded plugin \"$id\" has no manifest.json" }
				BackupArchive.validateEmbeddedPlugin(
					pluginDir,
					id,
					plugin,
				)
			}
		}

		val hasBackground = BackupArchive.hasBackground(backup)
		val background = if (hasBackground) {
			val path = checkNotNull(backgroundPath) {
				"Selected background image is not readable"
			}
			val filesRoot = File(dataDir, "files").canonicalFile
			File(path).canonicalFile.also { source ->
				require(
					source.path.startsWith(filesRoot.path + File.separator) &&
						source.isFile &&
						source.canRead(),
				) { "Selected background image is not an accessible app file" }
				totalBytes = BackupArchiveOutput.reserveBytes(
					source.length(),
					BackupArchive.MAX_ARCHIVE_ENTRY_BYTES,
					totalBytes,
				)
				require(++entryCount <= BackupArchive.MAX_ARCHIVE_ENTRIES) {
					"Backup contains too many files"
				}
			}
		} else {
			null
		}

		ZipOutputStream(java.io.BufferedOutputStream(output)).use { zip ->
			zip.putNextEntry(ZipEntry(BackupArchive.BACKUP_ENTRY))
			zip.write(backupBytes)
			zip.closeEntry()
			var writtenBytes = backupBytes.size.toLong()

			for ((id, file, relativePath) in pluginFiles) {
				writtenBytes = BackupArchiveOutput.writeFile(
					zip,
					"plugins/$id/$relativePath",
					file,
					writtenBytes,
				)
			}
			for ((id, relativePath, file) in pluginDataFiles) {
				writtenBytes = BackupArchiveOutput.writeFile(
					zip,
					"plugin-data/$id/$relativePath",
					file,
					writtenBytes,
				)
			}
			background?.let {
				BackupArchiveOutput.writeFile(zip, BackupArchive.BACKGROUND_ENTRY, it, writtenBytes)
			}
		}
	}
}
