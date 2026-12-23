package dev.zaveqo.cloudsync

import java.io.File
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

internal object BackupArchiveOutput {
	fun writeFile(
		zip: ZipOutputStream,
		entryName: String,
		file: File,
		bytesBefore: Long,
	): Long {
		zip.putNextEntry(ZipEntry(entryName))
		var entryBytes = 0L
		var totalBytes = bytesBefore
		file.inputStream().buffered().use { source ->
			val buffer = ByteArray(8192)
			while (true) {
				val read = source.read(buffer)
				if (read < 0) break
				require(
					read.toLong() <= BackupArchive.MAX_ARCHIVE_ENTRY_BYTES - entryBytes &&
						read.toLong() <= BackupArchive.MAX_ARCHIVE_BYTES - totalBytes,
				) { "Backup ZIP exceeds the supported size" }
				entryBytes += read
				totalBytes += read
				zip.write(buffer, 0, read)
			}
		}
		zip.closeEntry()
		return totalBytes
	}

	fun reserveBytes(size: Long, entryLimit: Long, total: Long): Long {
		if (size < 0 || size > entryLimit || size > BackupArchive.MAX_ARCHIVE_BYTES - total) {
			throw IllegalArgumentException("Backup ZIP exceeds the supported size")
		}
		return total + size
	}
}
