package com.example.xem_video.network

import android.app.*
import android.content.Context
import android.content.Intent
import com.example.xem_video.MainActivity
import com.example.xem_video.util.AppUtils
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.flow.MutableStateFlow
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit

object RemoteMonitorState {
    val sharing = MutableStateFlow(false)
    val requested = MutableStateFlow(false)
    @Volatile var notifiedToken = ""
}

class MonitorRevoked : Exception("Phiên chia sẻ đã dừng")

class RemoteMonitorClient {
    private val client = OkHttpClient.Builder().addInterceptor(BackendAccess.interceptor)
        .followRedirects(false).followSslRedirects(false).callTimeout(6, TimeUnit.SECONDS).build()
    private fun url(base: String, device: String, path: String): String {
        val origin = if (base.startsWith("http://") || base.startsWith("https://")) base.trimEnd('/') else "http://" + base.trimEnd('/')
        return origin + "/api/v1/monitor/" + android.net.Uri.encode(device) + "/" + path
    }
    private suspend fun request(base: String, device: String, path: String, token: String? = null, body: RequestBody? = null, method: String = "POST", epoch: String? = null): JSONObject = withContext(Dispatchers.IO) {
        val builder = Request.Builder().url(url(base, device, path))
        token?.let { builder.header("X-Monitor-Token", it) }
        epoch?.let { builder.header("X-Input-Epoch", it) }
        if (body != null) builder.method(method, body) else builder.get()
        client.newCall(builder.build()).execute().use {
            if (it.code == 401 && token != null) throw MonitorRevoked()
            check(it.isSuccessful) { "Theo dõi HTTP ${it.code}" }
            JSONObject(it.body?.string() ?: "{}")
        }
    }
    suspend fun control(base: String, device: String) = request(base, device, "control")
    suspend fun open(base: String, device: String): String = request(base, device, "remote", body = "{}".toRequestBody("application/json".toMediaType())).getString("upload_token")
    suspend fun frame(base: String, device: String, token: String, bytes: ByteArray) {
        require(bytes.size <= 512 * 1024) { "Khung hình quá lớn" }
        request(base, device, "frame", token, bytes.toRequestBody("image/jpeg".toMediaType()), "PUT")
    }
    suspend fun logs(base: String, device: String, token: String, events: List<String>) {
        val rows = JSONArray(); events.forEach { rows.put(JSONObject(it)) }
        request(base, device, "events", token, JSONObject().put("events", rows).toString().toRequestBody("application/json".toMediaType()))
    }
    suspend fun close(base: String, device: String, token: String) {
        request(base, device, "publisher-stop", token, "{}".toRequestBody("application/json".toMediaType()))
    }
    suspend fun nextInput(base: String, device: String, token: String, epoch: String) = request(base, device, "input-next", token, epoch = epoch)
    suspend fun inputResult(base: String, device: String, token: String, epoch: String, id: String, ok: Boolean) {
        val body = JSONObject().put("id", id).put("status", if (ok) "SUCCEEDED" else "FAILED")
            .put("message", if (ok) "" else "Không thực hiện được; kiểm tra focus, Accessibility hoặc hướng màn hình")
        request(base, device, "input-result", token, body.toString().toRequestBody("application/json".toMediaType()), epoch = epoch)
    }
    suspend fun poll(context: Context) {
        val command = control(AppUtils.getServerIp(context), AppUtils.getDeviceId(context))
        val active = command.optBoolean("requested") && command.optString("source") == "remote"
        RemoteMonitorState.requested.value = active
        val token = command.optString("upload_token")
        if (!active) { RemoteMonitorState.notifiedToken = ""; return }
        if (RemoteMonitorState.sharing.value || token == RemoteMonitorState.notifiedToken) return
        RemoteMonitorState.notifiedToken = token
        withContext(Dispatchers.Main) {
            val manager = context.getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(NotificationChannel("monitor_request", "Yêu cầu theo dõi realtime", NotificationManager.IMPORTANCE_DEFAULT))
            val open = PendingIntent.getActivity(context, 2005,
                Intent(context, MainActivity::class.java).putExtra("request_monitor", true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            try {
                manager.notify(2005, Notification.Builder(context, "monitor_request").setSmallIcon(android.R.drawable.ic_menu_camera)
                    .setContentTitle("Web yêu cầu xem màn hình thiết bị")
                    .setContentText("Chạm để đồng ý chia sẻ màn hình và log. Bạn có thể dừng bất cứ lúc nào.")
                    .setContentIntent(open).setAutoCancel(true).build())
            } catch (_: SecurityException) { /* The in-app share button remains available. */ }
        }
    }
}
