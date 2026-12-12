package com.example.xem_video.engine

import android.os.SystemClock
import android.util.Log
import org.json.JSONObject
import java.util.concurrent.atomic.AtomicLong
import java.util.concurrent.CopyOnWriteArraySet
import android.content.Context
import com.example.xem_video.util.AppUtils

/** Debug-only structured log stream, independent of UiAutomation and screen capture. */
object LiveDiagnostics {
    @Volatile var enabled = false
    @Volatile private var secrets: Map<String, Any> = emptyMap()
    private val sequence = AtomicLong()
    private var appContext: Context? = null
    private val listeners = CopyOnWriteArraySet<(String) -> Unit>()
    fun configure(context: Context) { appContext = context.applicationContext }
    fun subscribe(listener: (String) -> Unit) { listeners.add(listener) }
    fun unsubscribe(listener: (String) -> Unit) { listeners.remove(listener) }
    fun remember(values: Map<String, Any>) { secrets = values.toMap() }
    fun redact(message: String): String = ScenarioLogRedactor.mask(message, secrets + mapOf("payload" to message))
    fun emit(message: String, running: Boolean, connected: Boolean) {
        if (!enabled && listeners.isEmpty()) return
        val event = JSONObject().put("seq", sequence.incrementAndGet())
            .put("time", System.currentTimeMillis()).put("elapsedMs", SystemClock.elapsedRealtime())
            .put("running", running).put("serviceConnected", connected)
            .put("message", message.take(600)).put("truncated", message.length > 600)
        appContext?.let {
            event.put("deviceId", AppUtils.getDeviceId(it)).put("server", AppUtils.getServerIp(it))
        }
        val json = event.toString()
        if (enabled) Log.i("ScenarioMonitor", json)
        listeners.forEach { listener -> try { listener(json) } catch (_: Exception) {} }
    }
}
