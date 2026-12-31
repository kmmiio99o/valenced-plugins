package dev.kmmiio99o.customappicons

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.util.Base64

/** Decoding and shaping of the picked image into a launcher-sized square. */
internal object IconBitmap {
	/** Longest edge of the pinned bitmap; launchers mask it down to their grid. */
	private const val MAX_SIZE = 512

	/**
	 * Per-side cap when trimming flat margins, as a fraction of the dimension.
	 * Caps the zoom so a mostly-flat image can never be cropped down to a
	 * sliver of its content (and never below 20% of the original on an axis).
	 */
	private const val MAX_TRIM_RATIO = 0.4

	/** Channel tolerance when matching a pixel against the flat background. */
	private const val COLOR_TOLERANCE = 24

	/** Alpha at or below which a pixel counts as transparent padding. */
	private const val ALPHA_FLAT = 8

	/**
	 * Fraction of the canvas the artwork occupies. Launcher masks are
	 * inscribed circles (diameter = canvas), so a centred square at 70% puts
	 * its corners at 0.495 of the half-width — just inside the mask's 0.5
	 * radius — and the whole image stays visible instead of being cropped
	 * at "full bleed" size. The ring around it is filled with the image's
	 * own background colour.
	 */
	private const val CONTENT_RATIO = 0.70

	/**
	 * Decodes a `data:image/...;base64,` payload into a square bitmap no larger
	 * than [MAX_SIZE], centre-cropped the way launchers crop app icons.
	 *
	 * Flat margins (transparent padding or a letterboxed white canvas — what
	 * the picker often hands back) are trimmed first so the actual artwork
	 * fills the launcher icon instead of sitting inside a thick border.
	 *
	 * @return `null` when the payload isn't decodable as an image.
	 */
	fun decode(dataUri: String): Bitmap? {
		val payload = dataUri.substringAfter("base64,", "")
		if (payload.isEmpty()) return null
		val bytes = try {
			Base64.decode(payload, Base64.DEFAULT)
		} catch (_: IllegalArgumentException) {
			return null
		}

		val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
		BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
		if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null

		// Decode with headroom for the centre crop, but never more than 4x target.
		val options = BitmapFactory.Options().apply {
			inPreferredConfig = Bitmap.Config.ARGB_8888
			var sample = 1
			while (maxOf(bounds.outWidth, bounds.outHeight) / (sample * 2) >= MAX_SIZE) {
				sample *= 2
			}
			inSampleSize = sample
		}
		val raw = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
			?: return null

		val filled = trimFlatMargins(raw) ?: raw
		val side = minOf(filled.width, filled.height)
		val cropped = Bitmap.createBitmap(
			filled,
			(filled.width - side) / 2,
			(filled.height - side) / 2,
			side,
			side,
		)

		// Fit the artwork inside the launcher's circular mask and centre it
		// on a canvas filled with its own background colour, so the whole
		// image shows instead of the mask slicing its edges off.
		val contentSide = (MAX_SIZE * CONTENT_RATIO).toInt()
		val content = if (side > contentSide) {
			Bitmap.createScaledBitmap(cropped, contentSide, contentSide, true)
		} else {
			cropped
		}
		val inset = (MAX_SIZE - content.width) / 2
		val canvas = Bitmap.createBitmap(MAX_SIZE, MAX_SIZE, Bitmap.Config.ARGB_8888)
		canvas.eraseColor(backgroundColor(cropped))
		Canvas(canvas).drawBitmap(
			content,
			inset.toFloat(),
			inset.toFloat(),
			Paint(Paint.FILTER_BITMAP_FLAG),
		)

		// Release every intermediate that isn't the result (`distinct` keeps
		// identity-equal steps — createBitmap can return its source — from
		// being recycled twice).
		for (intermediate in listOf(raw, filled, cropped, content).distinct()) {
			if (intermediate !== canvas) intermediate.recycle()
		}
		return canvas
	}

	/**
	 * Crops away borders where every pixel is transparent or matches a single
	 * flat colour, so letterboxed/padded picks stretch to the icon edges.
	 *
	 * Trimming only starts when all four corners agree on the background —
	 * a full-bleed photo or busy artwork has differing corners and is left
	 * untouched.
	 *
	 * @return the cropped bitmap, or `null` when there is nothing to trim.
	 */
	private fun trimFlatMargins(source: Bitmap): Bitmap? {
		val width = source.width
		val height = source.height
		if (width < 16 || height < 16) return null

		val pixels = IntArray(width * height)
		try {
			source.getPixels(pixels, 0, width, 0, 0, width, height)
		} catch (_: Exception) {
			return null
		}

		val background = flatCornerColor(pixels, width, height) ?: return null
		val maxTrimX = (width * MAX_TRIM_RATIO).toInt()
		val maxTrimY = (height * MAX_TRIM_RATIO).toInt()

		var left = 0
		var right = width - 1
		var top = 0
		var bottom = height - 1

		while (top <= bottom && top < maxTrimY && rowFlat(pixels, width, top, left, right, background)) {
			top++
		}
		while (bottom > top && height - 1 - bottom < maxTrimY && rowFlat(pixels, width, bottom, left, right, background)) {
			bottom--
		}
		while (left <= right && left < maxTrimX && columnFlat(pixels, width, left, top, bottom, background)) {
			left++
		}
		while (right > left && width - 1 - right < maxTrimX && columnFlat(pixels, width, right, top, bottom, background)) {
			right--
		}

		if (left == 0 && top == 0 && right == width - 1 && bottom == height - 1) return null
		val newWidth = right - left + 1
		val newHeight = bottom - top + 1
		// The per-side cap already guarantees ≥20% per axis; this double-checks
		// it and keeps a fully-flat image (all corners alike, no artwork) whole.
		if (newWidth < width / 5 || newHeight < height / 5) return null

		return try {
			Bitmap.createBitmap(source, left, top, newWidth, newHeight)
		} catch (_: Exception) {
			null
		}
	}

	/**
	 * The average of the four corner pixels: the colour the artwork was
	 * sitting on (its trimmed margin, or a blend of a full-bleed photo's
	 * edges), used to fill the ring around the scaled-down image so the icon
	 * still reads as one piece.
	 */
	private fun backgroundColor(source: Bitmap): Int {
		val corners = try {
			intArrayOf(
				source.getPixel(0, 0),
				source.getPixel(source.width - 1, 0),
				source.getPixel(0, source.height - 1),
				source.getPixel(source.width - 1, source.height - 1),
			)
		} catch (_: Exception) {
			return 0
		}
		var alpha = 0
		var red = 0
		var green = 0
		var blue = 0
		for (corner in corners) {
			alpha += corner ushr 24
			red += (corner shr 16) and 0xFF
			green += (corner shr 8) and 0xFF
			blue += corner and 0xFF
		}
		return ((alpha / 4) shl 24) or
			((red / 4) shl 16) or
			((green / 4) shl 8) or
			(blue / 4)
	}

	/**
	 * The shared colour of the four corners, or `null` when the corners
	 * disagree — which means the image is full-bleed and must not be trimmed.
	 */
	private fun flatCornerColor(pixels: IntArray, width: Int, height: Int): Int? {
		val corners = intArrayOf(
			pixels[0],
			pixels[width - 1],
			pixels[(height - 1) * width],
			pixels[height * width - 1],
		)
		for (corner in corners) {
			if (!isFlat(corner, corners[0])) return null
		}
		return corners[0]
	}

	private fun rowFlat(
		pixels: IntArray,
		width: Int,
		row: Int,
		left: Int,
		right: Int,
		background: Int,
	): Boolean {
		val offset = row * width
		for (x in left..right) {
			if (!isFlat(pixels[offset + x], background)) return false
		}
		return true
	}

	private fun columnFlat(
		pixels: IntArray,
		width: Int,
		column: Int,
		top: Int,
		bottom: Int,
		background: Int,
	): Boolean {
		for (y in top..bottom) {
			if (!isFlat(pixels[y * width + column], background)) return false
		}
		return true
	}

	/** Transparent pixels count as padding; opaque ones must match the background. */
	private fun isFlat(pixel: Int, background: Int): Boolean {
		if (pixel ushr 24 <= ALPHA_FLAT) return true
		if (background ushr 24 <= ALPHA_FLAT) {
			// Background is transparent: only transparency matches it.
			return false
		}
		val dr = ((pixel shr 16) and 0xFF) - ((background shr 16) and 0xFF)
		val dg = ((pixel shr 8) and 0xFF) - ((background shr 8) and 0xFF)
		val db = (pixel and 0xFF) - (background and 0xFF)
		return maxOf(kotlin.math.abs(dr), kotlin.math.abs(dg), kotlin.math.abs(db)) <= COLOR_TOLERANCE
	}
}
