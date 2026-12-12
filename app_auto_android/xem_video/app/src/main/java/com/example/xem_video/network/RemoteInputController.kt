package com.example.xem_video.network

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.graphics.Path
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.DisplayMetrics
import android.view.WindowManager
import android.view.accessibility.AccessibilityNodeInfo
import com.example.xem_video.service.AutoClickService
import com.example.xem_video.util.AppUtils
import kotlinx.coroutines.*
import org.json.JSONObject
import kotlin.coroutines.resume
import kotlin.math.abs

/** A command is claimed once; uncertain delivery is never replayed. */
class RemoteInputController(private val service: AutoClickService) {
    private val client = RemoteMonitorClient()
    suspend fun run() {
        while (currentCoroutineContext().isActive) {
            try {
                val base = AppUtils.getServerIp(service)
                val device = AppUtils.getDeviceId(service)
                val control = client.control(base, device)
                val enabled = control.optBoolean("requested") && control.optBoolean("input_enabled")
                val ready = service.setRemoteManual(enabled)
                if (enabled && ready) {
                    val token = control.getString("upload_token")
                    val epoch = control.getString("input_epoch")
                    val started = SystemClock.elapsedRealtime()
                    val command = client.nextInput(base, device, token, epoch).optJSONObject("command")
                    if (command != null) {
                        var ok = false
                        try {
                            // A slow response must not cause a delayed click on a different screen.
                            check(SystemClock.elapsedRealtime() - started < minOf(3000L, command.optLong("valid_for_ms", 0)))
                            val current = client.control(base, device)
                            check(current.optBoolean("input_enabled") && current.optString("input_epoch") == epoch && current.optString("upload_token") == token)
                            check(SystemClock.elapsedRealtime() - started < minOf(3000L, command.optLong("valid_for_ms", 0)))
                            ok = withContext(Dispatchers.Main) { execute(command) }
                        } catch (e: CancellationException) { throw e
                        } catch (_: Exception) { }
                        client.inputResult(base, device, token, epoch, command.getString("id"), ok)
                    }
                }
            } catch (e: CancellationException) { throw e
            } catch (_: Exception) { /* Keep manual mode during outages; never restart automation. */ }
            delay(if (service.manualControl) 350 else 1500)
        }
    }

    @Suppress("DEPRECATION")
    private suspend fun execute(c: JSONObject): Boolean {
        check(service.manualControl && AutoClickService.isServiceConnected.value)
        return when (c.getString("action")) {
            "home" -> service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_HOME)
            "back" -> service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK)
            "recents" -> service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_RECENTS)
            "text" -> {
                val focused = service.rootInActiveWindow?.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)
                if (focused == null) false else try {
                    focused.isEditable && focused.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, Bundle().apply {
                        putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, c.getString("text"))
                    })
                } finally { focused.recycle() }
            }
            "tap", "swipe" -> {
                val metrics = DisplayMetrics()
                (service.getSystemService(WindowManager::class.java)).defaultDisplay.getRealMetrics(metrics)
                val aspect = metrics.widthPixels.toDouble() / metrics.heightPixels
                check(abs(aspect - c.getDouble("aspect")) < 0.04) { "Màn hình đã xoay" }
                fun x(key: String) = (c.getDouble(key).coerceIn(0.0, 1.0) * (metrics.widthPixels - 1)).toFloat()
                fun y(key: String) = (c.getDouble(key).coerceIn(0.0, 1.0) * (metrics.heightPixels - 1)).toFloat()
                val path = Path().apply {
                    moveTo(x("x"), y("y"))
                    if (c.getString("action") == "swipe") lineTo(x("end_x"), y("end_y"))
                }
                val duration = if (c.getString("action") == "swipe") c.optLong("duration", 350).coerceIn(50, 2000) else 80L
                val gesture = GestureDescription.Builder().addStroke(GestureDescription.StrokeDescription(path, 0, duration)).build()
                withTimeout(3000) {
                    suspendCancellableCoroutine { continuation ->
                        val accepted = service.dispatchGesture(gesture, object : AccessibilityService.GestureResultCallback() {
                            override fun onCompleted(gestureDescription: GestureDescription?) { if (continuation.isActive) continuation.resume(true) }
                            override fun onCancelled(gestureDescription: GestureDescription?) { if (continuation.isActive) continuation.resume(false) }
                        }, Handler(Looper.getMainLooper()))
                        if (!accepted && continuation.isActive) continuation.resume(false)
                    }
                }
            }
            else -> false
        }
    }
}
