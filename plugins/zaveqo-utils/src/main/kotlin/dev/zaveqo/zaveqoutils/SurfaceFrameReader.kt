package dev.zaveqo.zaveqoutils

import android.graphics.SurfaceTexture
import android.opengl.EGL14
import android.opengl.EGLConfig
import android.opengl.EGLContext
import android.opengl.EGLDisplay
import android.opengl.EGLSurface
import android.opengl.GLES11Ext
import android.opengl.GLES20
import android.os.Handler
import android.os.HandlerThread
import java.io.Closeable
import java.io.IOException
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer

internal class SurfaceFrameReader(
	private val width: Int,
	private val height: Int,
	private val outputWidth: Int,
	private val outputHeight: Int,
	private val rotation: Int,
) : Closeable {
	private val frameLock = Object()
	private var frameAvailable = false
	private var callbackThread: HandlerThread? = null
	private var display: EGLDisplay? = null
	private var context: EGLContext? = null
	private var pbuffer: EGLSurface? = null
	private var textureId = 0
	private var program = 0
	private var surface: SurfaceTexture? = null
	private var textureMatrix = FloatArray(16)
	private val frame = ByteBuffer
		.allocateDirect(outputWidth * outputHeight * 4)
		.order(ByteOrder.nativeOrder())
	private val quad: FloatBuffer = ByteBuffer
		.allocateDirect(16 * 4)
		.order(ByteOrder.nativeOrder())
		.asFloatBuffer()
		.apply {
			put(
				floatArrayOf(
					-1f, -1f, 0f, 0f,
					1f, -1f, 1f, 0f,
					-1f, 1f, 0f, 1f,
					1f, 1f, 1f, 1f,
				),
			)
			position(0)
		}
	private var positionAttribute = -1
	private var coordinateAttribute = -1
	private var matrixUniform = -1
	private var rotationUniform = -1
	private var samplerUniform = -1

	val surfaceTexture: SurfaceTexture
		get() = checkNotNull(surface)

	fun start() {
		val eglDisplay = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY)
		check(eglDisplay != EGL14.EGL_NO_DISPLAY) { "Unable to initialize the video renderer" }
		display = eglDisplay
		val version = IntArray(2)
		check(EGL14.eglInitialize(eglDisplay, version, 0, version, 1)) {
			"Unable to initialize the video renderer"
		}
		val configs = arrayOfNulls<EGLConfig>(1)
		val configCount = IntArray(1)
		val attributes = intArrayOf(
			EGL14.EGL_RED_SIZE, 8,
			EGL14.EGL_GREEN_SIZE, 8,
			EGL14.EGL_BLUE_SIZE, 8,
			EGL14.EGL_ALPHA_SIZE, 8,
			EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT,
			EGL14.EGL_SURFACE_TYPE, EGL14.EGL_PBUFFER_BIT,
			EGL14.EGL_NONE,
		)
		check(
			EGL14.eglChooseConfig(
				eglDisplay,
				attributes,
				0,
				configs,
				0,
				configs.size,
				configCount,
				0,
			) && configCount[0] > 0,
		) { "No compatible video renderer is available" }
		val config = checkNotNull(configs[0])
		val eglContext = EGL14.eglCreateContext(
			eglDisplay,
			config,
			EGL14.EGL_NO_CONTEXT,
			intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE),
			0,
		)
		check(eglContext != EGL14.EGL_NO_CONTEXT) {
			"Unable to create the video renderer context"
		}
		context = eglContext
		val eglSurface = EGL14.eglCreatePbufferSurface(
			eglDisplay,
			config,
			intArrayOf(
				EGL14.EGL_WIDTH, outputWidth,
				EGL14.EGL_HEIGHT, outputHeight,
				EGL14.EGL_NONE,
			),
			0,
		)
		check(eglSurface != EGL14.EGL_NO_SURFACE) {
			"Unable to create the video frame surface"
		}
		pbuffer = eglSurface
		makeCurrent()
		createTexture()
		program = createProgram()
		positionAttribute = GLES20.glGetAttribLocation(program, "aPosition")
		coordinateAttribute = GLES20.glGetAttribLocation(program, "aCoordinate")
		matrixUniform = GLES20.glGetUniformLocation(program, "uMatrix")
		rotationUniform = GLES20.glGetUniformLocation(program, "uRotation")
		samplerUniform = GLES20.glGetUniformLocation(program, "uTexture")

		val thread = HandlerThread("zaveqo-mp4-gif-frame").also { it.start() }
		callbackThread = thread
		surface = SurfaceTexture(textureId).apply {
			setDefaultBufferSize(width, height)
			setOnFrameAvailableListener({
				synchronized(frameLock) {
					frameAvailable = true
					frameLock.notifyAll()
				}
			}, Handler(thread.looper))
		}
	}

	fun prepareForFrame() {
		synchronized(frameLock) { frameAvailable = false }
	}

	fun awaitFrame() {
		synchronized(frameLock) {
			val deadline = System.nanoTime() + FRAME_TIMEOUT_NS
			while (!frameAvailable) {
				val remainingMs = (deadline - System.nanoTime()) / 1_000_000L
				if (remainingMs <= 0L) throw IOException("The video decoder did not return a frame")
				try {
					frameLock.wait(remainingMs)
				} catch (error: InterruptedException) {
					Thread.currentThread().interrupt()
					throw IOException("Video conversion was interrupted", error)
				}
			}
			frameAvailable = false
		}
	}

	fun updateTexImage() {
		makeCurrent()
		surfaceTexture.updateTexImage()
		surfaceTexture.getTransformMatrix(textureMatrix)
	}

	fun read(): ByteBuffer {
		makeCurrent()
		GLES20.glViewport(0, 0, outputWidth, outputHeight)
		GLES20.glUseProgram(program)
		GLES20.glActiveTexture(GLES20.GL_TEXTURE0)
		GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, textureId)
		GLES20.glUniformMatrix4fv(matrixUniform, 1, false, textureMatrix, 0)
		GLES20.glUniform1i(rotationUniform, rotation)
		GLES20.glUniform1i(samplerUniform, 0)
		quad.position(0)
		GLES20.glEnableVertexAttribArray(positionAttribute)
		GLES20.glVertexAttribPointer(
			positionAttribute,
			2,
			GLES20.GL_FLOAT,
			false,
			16,
			quad,
		)
		quad.position(2)
		GLES20.glEnableVertexAttribArray(coordinateAttribute)
		GLES20.glVertexAttribPointer(
			coordinateAttribute,
			2,
			GLES20.GL_FLOAT,
			false,
			16,
			quad,
		)
		quad.position(0)
		GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
		GLES20.glFinish()
		frame.position(0)
		GLES20.glReadPixels(
			0,
			0,
			outputWidth,
			outputHeight,
			GLES20.GL_RGBA,
			GLES20.GL_UNSIGNED_BYTE,
			frame,
		)
		val glError = GLES20.glGetError()
		if (glError != GLES20.GL_NO_ERROR) {
			throw IOException("The video renderer failed (GL error $glError)")
		}
		frame.position(0)
		return frame
	}

	private fun createTexture() {
		val textures = IntArray(1)
		GLES20.glGenTextures(1, textures, 0)
		textureId = textures[0]
		GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, textureId)
		GLES20.glTexParameteri(
			GLES11Ext.GL_TEXTURE_EXTERNAL_OES,
			GLES20.GL_TEXTURE_MIN_FILTER,
			GLES20.GL_LINEAR,
		)
		GLES20.glTexParameteri(
			GLES11Ext.GL_TEXTURE_EXTERNAL_OES,
			GLES20.GL_TEXTURE_MAG_FILTER,
			GLES20.GL_LINEAR,
		)
		GLES20.glTexParameteri(
			GLES11Ext.GL_TEXTURE_EXTERNAL_OES,
			GLES20.GL_TEXTURE_WRAP_S,
			GLES20.GL_CLAMP_TO_EDGE,
		)
		GLES20.glTexParameteri(
			GLES11Ext.GL_TEXTURE_EXTERNAL_OES,
			GLES20.GL_TEXTURE_WRAP_T,
			GLES20.GL_CLAMP_TO_EDGE,
		)
	}

	private fun createProgram(): Int {
		val vertexShader = compileShader(
			GLES20.GL_VERTEX_SHADER,
			"""
				attribute vec2 aPosition;
				attribute vec2 aCoordinate;
				uniform mat4 uMatrix;
				uniform int uRotation;
				varying vec2 vCoordinate;
				void main() {
					vec2 uv = aCoordinate;
					if (uRotation == 90) uv = vec2(uv.y, 1.0 - uv.x);
					else if (uRotation == 180) uv = vec2(1.0 - uv.x, 1.0 - uv.y);
					else if (uRotation == 270) uv = vec2(1.0 - uv.y, uv.x);
					vCoordinate = (uMatrix * vec4(uv, 0.0, 1.0)).xy;
					gl_Position = vec4(aPosition, 0.0, 1.0);
				}
			""".trimIndent(),
		)
		val fragmentShader = compileShader(
			GLES20.GL_FRAGMENT_SHADER,
			"""
				#extension GL_OES_EGL_image_external : require
				precision mediump float;
				uniform samplerExternalOES uTexture;
				varying vec2 vCoordinate;
				void main() {
					vec4 color = texture2D(uTexture, vCoordinate);
					gl_FragColor = vec4(color.rgb, 1.0);
				}
			""".trimIndent(),
		)
		val result = GLES20.glCreateProgram()
		GLES20.glAttachShader(result, vertexShader)
		GLES20.glAttachShader(result, fragmentShader)
		GLES20.glLinkProgram(result)
		val status = IntArray(1)
		GLES20.glGetProgramiv(result, GLES20.GL_LINK_STATUS, status, 0)
		check(status[0] != 0) {
			"Unable to link the video renderer: ${GLES20.glGetProgramInfoLog(result)}"
		}
		GLES20.glDeleteShader(vertexShader)
		GLES20.glDeleteShader(fragmentShader)
		return result
	}

	private fun compileShader(type: Int, source: String): Int {
		val shader = GLES20.glCreateShader(type)
		GLES20.glShaderSource(shader, source)
		GLES20.glCompileShader(shader)
		val status = IntArray(1)
		GLES20.glGetShaderiv(shader, GLES20.GL_COMPILE_STATUS, status, 0)
		check(status[0] != 0) {
			"Unable to compile the video renderer: ${GLES20.glGetShaderInfoLog(shader)}"
		}
		return shader
	}

	private fun makeCurrent() {
		val eglDisplay = checkNotNull(display)
		val eglSurface = checkNotNull(pbuffer)
		val eglContext = checkNotNull(context)
		check(EGL14.eglMakeCurrent(eglDisplay, eglSurface, eglSurface, eglContext)) {
			"Unable to activate the video renderer"
		}
	}

	override fun close() {
		surface?.release()
		callbackThread?.quitSafely()
		if (display != null && context != null && pbuffer != null) {
			try {
				makeCurrent()
				if (program != 0) GLES20.glDeleteProgram(program)
				if (textureId != 0) GLES20.glDeleteTextures(1, intArrayOf(textureId), 0)
			} catch (_: IllegalStateException) {
			}
			EGL14.eglMakeCurrent(
				checkNotNull(display),
				EGL14.EGL_NO_SURFACE,
				EGL14.EGL_NO_SURFACE,
				EGL14.EGL_NO_CONTEXT,
			)
			EGL14.eglDestroySurface(checkNotNull(display), checkNotNull(pbuffer))
			EGL14.eglDestroyContext(checkNotNull(display), checkNotNull(context))
			EGL14.eglTerminate(checkNotNull(display))
			EGL14.eglReleaseThread()
		}
	}

	private companion object {
		const val FRAME_TIMEOUT_NS = 5_000_000_000L
	}
}
