package dev.zaveqo.cloudsync

import android.app.Activity
import android.content.Intent
import android.net.Uri
import de.robv.android.xposed.XC_MethodHook
import de.robv.android.xposed.XposedBridge
import kotlinx.coroutines.CancellableContinuation
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resumeWithException

internal class BackupDocumentPicker {
	private val pickerLock = Any()
	private var pendingPicker: CancellableContinuation<Pair<Activity, Uri>?>? = null
	private var pendingPickerRequestCode: Int? = null
	private var activityResultHook: XC_MethodHook.Unhook? = null

	fun start() {
		val onActivityResult = Activity::class.java
			.getDeclaredMethod(
				"onActivityResult",
				Int::class.javaPrimitiveType,
				Int::class.javaPrimitiveType,
				Intent::class.java,
			)
			.apply { isAccessible = true }

		activityResultHook = XposedBridge.hookMethod(
			onActivityResult,
			object : XC_MethodHook() {
				override fun afterHookedMethod(param: MethodHookParam) {
					val requestCode = param.args.getOrNull(0) as? Int ?: return
					val continuation = synchronized(pickerLock) {
						if (pendingPickerRequestCode != requestCode) {
							return@afterHookedMethod
						}
						pendingPickerRequestCode = null
						pendingPicker.also { pendingPicker = null }
					} ?: return
					if (!continuation.isActive) return

					val uri = (param.args.getOrNull(2) as? Intent)?.data
					val destination =
						if (
							param.args.getOrNull(1) == Activity.RESULT_OK &&
							uri != null
						) {
							(param.thisObject as Activity) to uri
						} else {
							null
						}
					continuation.resumeWith(Result.success(destination))
				}
			},
		)
	}

	suspend fun pickDocument(
		requestCode: Int,
		intent: Intent,
		withAppActivity: (((Activity) -> Unit) -> Unit),
	): Pair<Activity, Uri>? = suspendCancellableCoroutine { continuation ->
		synchronized(pickerLock) {
			check(pendingPicker == null) {
				"Another file picker is already open"
			}
			pendingPicker = continuation
			pendingPickerRequestCode = requestCode
		}

		continuation.invokeOnCancellation {
			synchronized(pickerLock) {
				if (pendingPicker === continuation) {
					pendingPicker = null
					pendingPickerRequestCode = null
				}
			}
		}

		withAppActivity { activity ->
			activity.runOnUiThread {
				if (!continuation.isActive) return@runOnUiThread
				try {
					activity.startActivityForResult(intent, requestCode)
				} catch (error: Throwable) {
					synchronized(pickerLock) {
						if (pendingPicker === continuation) {
							pendingPicker = null
							pendingPickerRequestCode = null
						}
					}
					if (continuation.isActive) {
						continuation.resumeWithException(error)
					}
				}
			}
		}
	}

	fun stop() {
		activityResultHook?.unhook()
		activityResultHook = null
		synchronized(pickerLock) {
			pendingPickerRequestCode = null
			pendingPicker.also { pendingPicker = null }
		}?.cancel()
	}
}
