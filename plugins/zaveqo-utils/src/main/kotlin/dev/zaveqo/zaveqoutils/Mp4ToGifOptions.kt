package dev.zaveqo.zaveqoutils

import org.json.JSONObject

internal data class Mp4ToGifOptions(
	val fps: Int,
	val maxSide: Int,
	val maxDurationSeconds: Int,
	val maxFileSizeMb: Int,
) {
	companion object {
		fun fromJson(json: String): Mp4ToGifOptions {
			val values = JSONObject(json)
			return Mp4ToGifOptions(
				fps = values.getInt("fps").also { require(it in 5..30) },
				maxSide = values.getInt("maxSide").also { require(it in 160..640) },
				maxDurationSeconds = values.getInt("maxDurationSeconds").also {
					require(it in 2..15)
				},
				maxFileSizeMb = values.getInt("maxFileSizeMb").also {
					require(it in 1..16)
				},
			)
		}
	}
}
