package dev.zaveqo.cloudsync

import app.valenced.core.ValencedJson
import app.valenced.plugins.external.ExternalManifest
import app.valenced.plugins.external.validate
import org.json.JSONObject
import java.io.File
import java.io.InputStream
import java.io.OutputStream

internal object BackupArchive {
	const val BACKGROUND_ENTRY = "assets/background"
	internal const val BACKUP_ENTRY = "backup.json"
	internal const val BACKUP_SCHEMA = "valenced.local-backup"
	internal const val BACKUP_VERSION = 2
	private val SUPPORTED_BACKUP_VERSIONS = setOf(1, BACKUP_VERSION)
	internal const val MAX_ARCHIVE_BYTES = 2L shl 30
	internal const val MAX_ARCHIVE_ENTRY_BYTES = 1L shl 30
	internal const val MAX_BACKUP_JSON_BYTES = 64L shl 20
	internal const val MAX_ARCHIVE_ENTRIES = 100_000

	fun write(
		output: OutputStream,
		contents: String,
		backgroundPath: String?,
		dataDir: String,
	) = BackupArchiveWriter.write(output, contents, backgroundPath, dataDir)

	fun read(input: InputStream, sessionDir: File): String =
		BackupArchiveReader.read(input, sessionDir)

	internal fun embeddedPluginIds(backup: JSONObject): List<String> {
		val plugins = backup.optJSONObject("plugins")
			?: throw IllegalArgumentException("Backup is missing plugin data")
		return plugins.keys().asSequence().filter { id ->
			val plugin = plugins.optJSONObject(id) ?: return@filter false
			if (!plugin.optBoolean("binary")) return@filter false
			require(isSafePluginId(id)) { "Invalid embedded plugin ID: $id" }
			val source = plugin.optJSONObject("source")
			require(source != null && source.isNull("repo")) {
				"Only sideloaded plugins can contain embedded code"
			}
			true
		}.toList()
	}

	internal fun pluginDataAssets(backup: JSONObject): Map<String, List<String>> {
		val plugins = backup.optJSONObject("plugins")
			?: throw IllegalArgumentException("Backup is missing plugin data")
		return buildMap {
			for (id in plugins.keys()) {
				val plugin = plugins.getJSONObject(id)
				if (!plugin.has("assets")) continue
				require(id == LEGACY_THEMES_PLUGIN_ID) {
					"Unsupported plugin data assets: $id"
				}
				require(backup.optInt("version", -1) >= BACKUP_VERSION) {
					"Plugin data assets require backup version $BACKUP_VERSION"
				}
				val assets = plugin.getJSONArray("assets")
				val paths = (0 until assets.length()).map { index ->
					val path = assets.getString(index)
					require(path.startsWith("fonts/") && isSafeArchivePath(path)) {
						"Invalid Legacy Themes asset path: $path"
					}
					path
				}
				require(paths.distinct().size == paths.size) {
					"Duplicate Legacy Themes asset path"
				}
				put(id, paths)
			}
		}
	}

	internal fun pluginDataEntries(backup: JSONObject): Set<String> =
		pluginDataAssets(backup).flatMap { (id, paths) ->
			paths.map { "plugin-data/$id/$it" }
		}.toSet()

	internal fun validateEmbeddedPlugin(dir: File, id: String, backupPlugin: JSONObject) {
		val manifestFile = File(dir, "manifest.json")
		require(manifestFile.isFile) { "Embedded plugin \"$id\" has no manifest.json" }
		val manifest = ValencedJson.decodeFromString(
			ExternalManifest.serializer(),
			manifestFile.readText(),
		)
		manifest.validate()
		require(
			manifest.id == id &&
				manifest.version == backupPlugin.optString("version"),
		) { "Embedded plugin \"$id\" does not match backup.json" }
	}

	internal fun hasBackground(backup: JSONObject): Boolean =
		backup.optJSONObject("appearance")
			?.optJSONObject("themes")
			?.optJSONObject("background")
			?.optString("archivePath") == BACKGROUND_ENTRY

	internal fun validateBackupHeader(backup: JSONObject) {
		require(
			backup.optString("schema") == BACKUP_SCHEMA &&
				backup.optInt("version", -1) in SUPPORTED_BACKUP_VERSIONS,
		) { "Unsupported local backup format" }
	}

	internal fun isSafePluginId(id: String): Boolean =
		id.matches(Regex("[A-Za-z0-9.-]+")) && ".." !in id && !id.startsWith(".")

	internal const val LEGACY_THEMES_PLUGIN_ID = "valenced.themes.legacy"

	internal fun isSafeArchivePath(path: String): Boolean =
		path.isNotEmpty() &&
			!path.startsWith('/') &&
			'\\' !in path &&
			'\u0000' !in path &&
			path.split('/').all { it.isNotEmpty() && it != "." && it != ".." }
}
