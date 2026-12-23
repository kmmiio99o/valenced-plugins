package dev.zaveqo.cloudsync

import app.valenced.plugins.PluginPaths
import app.valenced.plugins.PluginStatesStore
import org.json.JSONObject
import java.io.File
import okio.FileSystem
import okio.Path.Companion.toPath

internal data class PluginDataFile(
	val id: String,
	val relativePath: String,
	val file: File,
)

internal object BackupPluginData {
	fun files(backup: JSONObject, dataDir: String): List<PluginDataFile> {
		val storageRoot = pluginStorageRoot(dataDir).canonicalFile
		return BackupArchive.pluginDataAssets(backup).flatMap { (id, assets) ->
			val pluginRoot = File(storageRoot, id).canonicalFile
			assets.map { relativePath ->
				val file = File(pluginRoot, relativePath).canonicalFile
				require(
					file.path.startsWith(pluginRoot.path + File.separator) &&
						file.isFile &&
						file.canRead(),
				) { "Legacy Themes font file is missing: $relativePath" }
				PluginDataFile(id, relativePath, file)
			}
		}
	}

	fun restore(
		sessionDir: File,
		backup: JSONObject,
		pluginIds: List<String>,
		dataDir: String,
	): List<String> {
		val declared = BackupArchive.pluginDataAssets(backup)
		require(pluginIds.distinct().size == pluginIds.size && pluginIds.all { it in declared }) {
			"Requested plugin data is not present in this backup"
		}
		val storageRoot = pluginStorageRoot(dataDir).canonicalFile
		for (id in pluginIds) {
			val pluginRoot = File(storageRoot, id).canonicalFile
			for (relativePath in declared.getValue(id)) {
				val source = File(sessionDir, "plugin-data/$id/$relativePath").canonicalFile
				require(source.path.startsWith(sessionDir.canonicalPath + File.separator) && source.isFile) {
					"Backup plugin data is missing: $relativePath"
				}
				val destination = File(pluginRoot, relativePath).canonicalFile
				require(destination.path.startsWith(pluginRoot.path + File.separator)) {
					"Plugin data path escapes its storage directory: $relativePath"
				}
				destination.parentFile?.let { check(it.mkdirs() || it.isDirectory) }
				source.copyTo(destination, overwrite = true)
			}
		}
		return pluginIds
	}

	private fun pluginStorageRoot(dataDir: String): File {
		val paths = PluginPaths(FileSystem.SYSTEM, dataDir.toPath())
		return paths.storageFor(PluginStatesStore.activeSlotId).toFile()
	}
}
