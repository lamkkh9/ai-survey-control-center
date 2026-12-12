package com.example.xem_video.service

import android.app.*
import android.content.Intent
import android.content.Context
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.*
import android.util.DisplayMetrics
import android.view.WindowManager
import com.example.xem_video.MainActivity
import com.example.xem_video.engine.ActionException
import kotlinx.coroutines.*

/** Android 9/10 screenshot fallback. Consent is held in memory until Android revokes it. */
class ScreenCaptureService : Service() {
    private val publisher = com.example.xem_video.network.RemoteMonitorPublisher(this)
    private var projection: MediaProjection? = null
    private var display: VirtualDisplay? = null
    private var reader: ImageReader? = null
    private var width = 0
    private var height = 0
    private var lastFrame: Bitmap? = null
    private val callback = object : MediaProjection.Callback() {
        override fun onStop() { release(); stopSelf() }
    }
    override fun onBind(intent: Intent?) = null
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == "STOP") { stopSelf(); return START_NOT_STICKY }
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel("screen_capture", "Chụp màn hình kịch bản", NotificationManager.IMPORTANCE_LOW))
        val stop = PendingIntent.getService(this, 0, Intent(this, javaClass).setAction("STOP"), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val notification = Notification.Builder(this, "screen_capture").setSmallIcon(android.R.drawable.ic_menu_camera)
            .setContentTitle(if (intent?.getBooleanExtra("monitor", false) == true) "Đang chia sẻ màn hình lên web" else "Cho phép kịch bản chụp màn hình")
            .setContentText("Bấm Dừng để ngừng chia sẻ và thu hồi quyền chụp màn hình")
            .setContentIntent(open).addAction(Notification.Action.Builder(null, "Dừng", stop).build()).setOngoing(true).build()
        if (Build.VERSION.SDK_INT >= 29) startForeground(2003, notification, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
        else startForeground(2003, notification)
        try {
            @Suppress("DEPRECATION")
            val data = intent?.getParcelableExtra<Intent>("consent") ?: error("Thiếu quyền chụp màn hình")
            release()
            projection = getSystemService(MediaProjectionManager::class.java).getMediaProjection(Activity.RESULT_OK, data)
            projection!!.registerCallback(callback, Handler(Looper.getMainLooper()))
            instance = this
            ensureDisplay()
            if (intent?.getBooleanExtra("monitor", false) == true) publisher.start(
                intent.getStringExtra("monitor_base") ?: error("Thiếu server"),
                intent.getStringExtra("monitor_device") ?: error("Thiếu mã thiết bị"),
                intent.getStringExtra("monitor_token") ?: error("Thiếu phiên chia sẻ"))
        } catch (e: Exception) {
            android.util.Log.e("ScreenCapture", "Không khởi tạo được", e)
            stopSelf()
        }
        return START_NOT_STICKY
    }
    @Suppress("DEPRECATION")
    private fun ensureDisplay() {
        val metrics = DisplayMetrics()
        (getSystemService(Context.WINDOW_SERVICE) as WindowManager).defaultDisplay.getRealMetrics(metrics)
        if (display != null && metrics.widthPixels == width && metrics.heightPixels == height) return
        reader?.close(); lastFrame?.recycle(); lastFrame = null
        width = metrics.widthPixels; height = metrics.heightPixels
        reader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2)
        if (display == null) {
            display = projection!!.createVirtualDisplay("Scenario capture", width, height, metrics.densityDpi,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, reader!!.surface, null, Handler(Looper.getMainLooper()))
        } else {
            // Android 14 permits only one createVirtualDisplay per consent token.
            display!!.resize(width, height, metrics.densityDpi)
            display!!.surface = reader!!.surface
        }
    }
    private suspend fun frame(): Bitmap = withContext(Dispatchers.Main) {
        ensureDisplay()
        withTimeout(5000) {
            var bitmap: Bitmap? = null
            while (bitmap == null) {
                ensureActive()
                val image = reader?.acquireLatestImage()
                if (image == null) {
                    // VirtualDisplay may emit no new frame when the screen is unchanged.
                    lastFrame?.let { bitmap = it.copy(Bitmap.Config.ARGB_8888, false) }
                    if (bitmap == null) delay(32)
                    continue
                }
                image.use {
                    val plane = it.planes[0]
                    val paddedWidth = plane.rowStride / plane.pixelStride
                    val padded = Bitmap.createBitmap(paddedWidth, height, Bitmap.Config.ARGB_8888)
                    try {
                        padded.copyPixelsFromBuffer(plane.buffer)
                        bitmap = if (paddedWidth == width) padded else Bitmap.createBitmap(padded, 0, 0, width, height)
                    } finally { if (bitmap !== padded) padded.recycle() }
                }
            }
            lastFrame?.recycle()
            lastFrame = bitmap!!.copy(Bitmap.Config.ARGB_8888, false)
            bitmap!!
        }
    }
    private fun release() {
        if (instance === this) instance = null
        display?.release(); display = null
        reader?.close(); reader = null
        lastFrame?.recycle(); lastFrame = null
        projection?.unregisterCallback(callback)
        projection?.stop(); projection = null
    }
    override fun onDestroy() { publisher.stop(); release(); super.onDestroy() }
    companion object {
        @Volatile private var instance: ScreenCaptureService? = null
        suspend fun capture(): Bitmap = withContext(Dispatchers.Main) {
            (instance ?: throw ActionException("Mở app và bấm Cho phép chụp màn hình Android 9/10 trước khi chạy OCR/ảnh/màu")).frame()
        }
    }
}
