@file:JvmName("CloudSync")

package dev.zaveqo.cloudsync

import android.content.Intent
import app.valenced.bridge.asDelegate
import app.valenced.plugins.plugin
import app.valenced.xposed.api.registerNativeAsyncMethod
import org.json.JSONObject
import java.io.File
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

private const val CREATE_ZIP_REQUEST_CODE = 0x4353
private const val OPEN_ZIP_REQUEST_CODE = 0x4354

@Suppress("UNUSED")
val cloudSync = plugin {
	val documentPicker = BackupDocumentPicker()
	val archiveSessions = ConcurrentHashMap<String, File>()

	start {
		documentPicker.start()
		val archiveRoot = File(appInfo.dataDir, "cache/valenced-local-backups")
		archiveRoot.deleteRecursively()
		archiveRoot.mkdirs()

		registerNativeAsyncMethod("${manifest.id}.saveBackupArchive") { args ->
			val argv = args.asDelegate()
			val fileName by argv.string()
			val contents by argv.string()
			val backgroundPath by argv.stringOrNull()
			require(
				fileName.endsWith(".zip", ignoreCase = true) &&
					fileName == fileName.substringAfterLast('/'),
			) {
				"Choose a valid ZIP file name"
			}

			val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
				addCategory(Intent.CATEGORY_OPENABLE)
				type = "application/zip"
				putExtra(Intent.EXTRA_TITLE, fileName)
			}
			val destination = documentPicker.pickDocument(
				CREATE_ZIP_REQUEST_CODE,
				intent,
			) { withAppActivity(it) }
				?: return@registerNativeAsyncMethod false

			val (activity, uri) = destination
			checkNotNull(activity.contentResolver.openOutputStream(uri, "w")) {
				"Unable to open the selected destination"
			}.use { output ->
				BackupArchive.write(
					output,
					contents,
					backgroundPath,
					appInfo.dataDir,
				)
			}
			true
		}

		registerNativeAsyncMethod("${manifest.id}.pickBackupArchive") {
			val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
				addCategory(Intent.CATEGORY_OPENABLE)
				type = "application/zip"
			}
			val selection = documentPicker.pickDocument(
				OPEN_ZIP_REQUEST_CODE,
				intent,
			) { withAppActivity(it) }
				?: return@registerNativeAsyncMethod null

			val (activity, uri) = selection
			val token = UUID.randomUUID().toString()
			val sessionDir = File(archiveRoot, token)
			try {
				val input = checkNotNull(activity.contentResolver.openInputStream(uri)) {
					"Unable to read the selected backup ZIP"
				}
				val contents = input.use { BackupArchive.read(it, sessionDir) }
				archiveSessions[token] = sessionDir
				mapOf("token" to token, "contents" to contents)
			} catch (error: Throwable) {
				sessionDir.deleteRecursively()
				throw error
			}
		}

		registerNativeAsyncMethod("${manifest.id}.applyBackupArchive") { args ->
			val argv = args.asDelegate()
			val token by argv.string()
			val pluginIds by argv.arrayList<String>()
			val pluginDataIds by argv.arrayList<String>()
			val includeBackground by argv.boolean()
			val sessionDir = checkNotNull(archiveSessions[token]) {
				"Backup import session expired"
			}
			val installed = BackupPlugins.restore(
				sessionDir,
				File(appInfo.dataDir, "files/valenced/plugins/dist"),
				pluginIds,
				appInfo.dataDir,
			)
			val pluginData = BackupPluginData.restore(
				sessionDir,
				JSONObject(File(sessionDir, "backup.json").readText()),
				pluginDataIds,
				appInfo.dataDir,
			)
			val backgroundPath = if (includeBackground) {
				File(sessionDir, BackupArchive.BACKGROUND_ENTRY)
					.takeIf(File::isFile)?.absolutePath
					?: throw IllegalArgumentException("Backup ZIP is missing its background image")
			} else {
				null
			}
			mapOf(
				"plugins" to installed,
				"pluginData" to pluginData,
				"backgroundPath" to backgroundPath,
			)
		}

		registerNativeAsyncMethod("${manifest.id}.restorePluginUpdatePreferences") { args ->
			val argv = args.asDelegate()
			val token by argv.string()
			val pluginIds by argv.arrayList<String>()
			val sessionDir = checkNotNull(archiveSessions[token]) {
				"Backup import session expired"
			}
			BackupPlugins.restoreUpdatePreferences(
				sessionDir,
				pluginIds,
				appInfo.dataDir,
			)
		}

		registerNativeAsyncMethod("${manifest.id}.finishBackupArchive") { args ->
			val token by args.asDelegate().string()
			archiveSessions.remove(token)?.deleteRecursively()
			null
		}
	}

	stop {
		documentPicker.stop()
		archiveSessions.values.forEach(File::deleteRecursively)
		archiveSessions.clear()
	}
}
