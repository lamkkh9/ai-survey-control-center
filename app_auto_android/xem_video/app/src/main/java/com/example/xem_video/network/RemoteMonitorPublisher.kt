package com.example.xem_video.network

import android.graphics.Bitmap
import com.example.xem_video.engine.LiveDiagnostics
import com.example.xem_video.service.AutoClickService
import com.example.xem_video.service.ScreenCaptureService
import kotlinx.coroutines.*
import java.io.ByteArrayOutputStream
import java.util.concurrent.LinkedBlockingDeque

/** Uploads only while the foreground MediaProjection service holds user consent. */
class RemoteMonitorPublisher(private val service: ScreenCaptureService) {
    private val client = RemoteMonitorClient()
    private val queue = LinkedBlockingDeque<String>(1000)
    private var job: Job? = null
    private var session: Triple<String, String, String>? = null
    private val listener: (String) -> Unit = { event ->
        if (!queue.offerLast(event)) { queue.pollFirst(); queue.offerLast(event) }
    }

    fun start(base: String, device: String, token: String) {
        stop(false)
        session = Triple(base, device, token)
        LiveDiagnostics.subscribe(listener)
        RemoteMonitorState.sharing.value = true
        job = CoroutineScope(SupervisorJob() + Dispatchers.IO).launch {
            supervisorScope {
                launch {
                    while (isActive) {
                        try {
                            val command = client.control(base, device)
                            if (!command.optBoolean("requested") || command.optString("source") != "remote" || command.optString("upload_token") != token) {
                                service.stopSelf(); return@launch
                            }
                        } catch (e: CancellationException) { throw e
                        } catch (_: Exception) { /* A transient outage does not revoke on-device consent. */ }
                        delay(3000)
                    }
                }
                launch {
                    var warned = false
                    while (isActive) {
                        try {
                            val original = ScreenCaptureService.capture()
                            var scaled: Bitmap? = null
                            val bytes = try {
                                val width = minOf(540, original.width)
                                val image = Bitmap.createScaledBitmap(original, width, maxOf(1, original.height * width / original.width), true)
                                scaled = image
                                ByteArrayOutputStream().use { output ->
                                    check(image.compress(Bitmap.CompressFormat.JPEG, 55, output))
                                    output.toByteArray()
                                }
                            } finally {
                                if (scaled !== original) scaled?.recycle()
                                original.recycle()
                            }
                            client.frame(base, device, token, bytes)
                            warned = false
                        } catch (e: CancellationException) { throw e
                        } catch (_: MonitorRevoked) { service.stopSelf(); return@launch
                        } catch (_: Exception) {
                            if (!warned) AutoClickService.addLog("Theo dõi Internet: tạm mất luồng hình, đang thử kết nối lại")
                            warned = true
                            delay(1500)
                        }
                        delay(400)
                    }
                }
                launch {
                    var pending = emptyList<String>()
                    while (isActive) {
                        try {
                            if (pending.isEmpty()) {
                                val batch = mutableListOf<String>()
                                queue.drainTo(batch, 50)
                                pending = batch
                            }
                            if (pending.isNotEmpty()) { client.logs(base, device, token, pending); pending = emptyList() }
                        } catch (e: CancellationException) { throw e
                        } catch (_: MonitorRevoked) { service.stopSelf(); return@launch
                        } catch (_: Exception) { delay(1500) }
                        delay(500)
                    }
                }
            }
        }
        AutoClickService.addLog("Đã bật chia sẻ màn hình và log qua Internet sau khi người dùng đồng ý")
    }

    fun stop(notifyServer: Boolean = true) {
        val previous = session
        session = null
        job?.cancel(); job = null
        LiveDiagnostics.unsubscribe(listener)
        queue.clear()
        RemoteMonitorState.sharing.value = false
        if (notifyServer && previous != null) CoroutineScope(Dispatchers.IO).launch {
            try { client.close(previous.first, previous.second, previous.third) } catch (_: Exception) {}
        }
    }
}
