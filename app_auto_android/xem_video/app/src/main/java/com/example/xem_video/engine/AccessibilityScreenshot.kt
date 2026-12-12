package com.example.xem_video.engine

import android.accessibilityservice.AccessibilityService
import android.graphics.Bitmap
import android.view.Display
import androidx.annotation.RequiresApi
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

/** Kept separate so Android 9 never loads API 30 screenshot callback types. */
@RequiresApi(30)
object AccessibilityScreenshot {
    suspend fun capture(service: AccessibilityService): Bitmap = suspendCancellableCoroutine { c ->
        service.takeScreenshot(Display.DEFAULT_DISPLAY, service.mainExecutor, object : AccessibilityService.TakeScreenshotCallback {
            override fun onSuccess(result: AccessibilityService.ScreenshotResult) {
                val buffer = result.hardwareBuffer
                try {
                    val hardware = Bitmap.wrapHardwareBuffer(buffer, result.colorSpace) ?: throw ActionException("Ảnh màn hình không đọc được")
                    val bitmap = try { hardware.copy(Bitmap.Config.ARGB_8888, false) } finally { hardware.recycle() }
                    if (c.isActive) c.resume(bitmap) else bitmap.recycle()
                } catch (e: Exception) { if (c.isActive) c.resumeWithException(e) }
                finally { buffer.close() }
            }
            override fun onFailure(errorCode: Int) {
                if (c.isActive) c.resumeWithException(ActionException("Android từ chối chụp màn hình (mã " + errorCode + "); màn hình bảo vệ không thể chụp"))
            }
        })
    }
}
