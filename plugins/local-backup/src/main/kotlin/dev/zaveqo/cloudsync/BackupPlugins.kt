package dev.zaveqo.cloudsync

import app.valenced.plugins.PluginPaths
import app.valenced.plugins.repos.PluginSource
import app.valenced.plugins.repos.SourcesStore
import org.json.JSONObject
import java.io.File
import java.util.UUID
import okio.FileSystem
import okio.Path.Companion.toPath

internal object BackupPlugins {
	fun restoreUpdatePreferences(
		sessionDir: File,
		pluginIds: List<String>,
		dataDir: String,
	): List<String> {
		val plugins = JSONObject(File(sessionDir, "backup.json").readText())
			.optJSONObject("plugins")
			?: throw IllegalArgumentException("Backup is missing plugin data")
		require(
			pluginIds.distinct().size == pluginIds.size &&
				pluginIds.all { id ->
					BackupArchive.isSafePluginId(id) &&
						plugins.optJSONObject(id)?.optJSONObject("source")
							?.let { !it.isNull("repo") } == true
				},
		) { "Requested update preferences are not present in this backup" }

		val paths = PluginPaths(FileSystem.SYSTEM, dataDir.toPath())
		SourcesStore.ensureLoaded(paths)
		for (id in pluginIds) {
			val source = plugins.getJSONObject(id).getJSONObject("source")
			SourcesStore.setHeld(id, source.optBoolean("held"))
		}
		return pluginIds
	}

	fun restore(
		sessionDir: File,
		distRoot: File,
		pluginIds: List<String>,
		dataDir: String,
	): List<String> {
		val backup = JSONObject(File(sessionDir, "backup.json").readText())
		val declared = BackupArchive.embeddedPluginIds(backup).toSet()
		require(pluginIds.distinct().size == pluginIds.size && pluginIds.all { it in declared }) {
			"Requested plugin files are not present in this backup"
		}
		if (pluginIds.isEmpty()) return emptyList()

		check(distRoot.mkdirs() || distRoot.isDirectory) { "Unable to access plugin directory" }
		val paths = PluginPaths(FileSystem.SYSTEM, dataDir.toPath())
		SourcesStore.ensureLoaded(paths)
		val previousSources = pluginIds.associateWith(SourcesStore::get)
		val staged = linkedMapOf<String, File>()
		val previous = linkedMapOf<String, File?>()
		val committed = mutableListOf<String>()
		val sourcesChanged = mutableListOf<String>()
		try {
			for (id in pluginIds) {
				val source = File(sessionDir, "plugins/$id").canonicalFile
				require(
					source.path.startsWith(sessionDir.canonicalPath + File.separator) &&
						source.isDirectory,
				) { "Embedded plugin directory is missing: $id" }
				BackupArchive.validateEmbeddedPlugin(
					source,
					id,
					backup.getJSONObject("plugins").getJSONObject(id),
				)
				val target = File(distRoot, ".backup-${UUID.randomUUID()}-$id")
				check(source.copyRecursively(target, overwrite = false)) {
					"Unable to stage plugin \"$id\""
				}
				staged[id] = target
			}

			for (id in pluginIds) {
				val destination = File(distRoot, id)
				val prior = destination.takeIf(File::exists)?.let {
					File(distRoot, ".backup-previous-${UUID.randomUUID()}-$id").also { previous ->
						check(it.renameTo(previous)) { "Unable to replace plugin \"$id\"" }
					}
				}
				previous[id] = prior
				committed += id
				check(staged.getValue(id).renameTo(destination)) {
					"Unable to install plugin \"$id\""
				}
			}

			for (id in pluginIds) {
				val source = backup.getJSONObject("plugins").getJSONObject(id)
					.optJSONObject("source")
				SourcesStore.set(
					id,
					PluginSource(repo = null, held = source?.optBoolean("held") == true),
				)
				sourcesChanged += id
			}
		} catch (error: Throwable) {
			for (id in committed.asReversed()) {
				val destination = File(distRoot, id)
				if (destination.exists() && !destination.deleteRecursively()) {
					error.addSuppressed(IllegalStateException("Unable to remove plugin \"$id\" during rollback"))
				}
				val prior = previous[id]
				if (prior != null && !prior.renameTo(destination)) {
					error.addSuppressed(IllegalStateException("Unable to restore plugin \"$id\" during rollback"))
				}
			}
			for (id in sourcesChanged.asReversed()) {
				try {
					val source = previousSources.getValue(id)
					if (source == null) SourcesStore.remove(id) else SourcesStore.set(id, source)
				} catch (rollbackError: Throwable) {
					error.addSuppressed(rollbackError)
				}
			}
			staged.values.forEach { stage ->
				if (stage.exists() && !stage.deleteRecursively()) {
					error.addSuppressed(IllegalStateException("Unable to remove staged plugin files"))
				}
			}
			throw error
		}

		previous.values.filterNotNull().forEach(File::deleteRecursively)
		return pluginIds
	}
}
