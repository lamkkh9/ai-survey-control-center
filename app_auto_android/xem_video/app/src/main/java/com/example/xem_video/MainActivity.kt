package com.example.xem_video

import android.os.Bundle
import androidx.activity.result.contract.ActivityResultContracts
import android.graphics.BitmapFactory
import android.provider.OpenableColumns
import android.widget.Toast
import java.io.File
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import com.example.xem_video.ui.MainScreen
import com.example.xem_video.ui.theme.Xem_videoTheme
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private var requestingMonitor = false
    private var pendingMonitor: Triple<String, String, String>? = null
    private val capturePermission = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val monitoring = pendingMonitor
        pendingMonitor = null
        if (result.resultCode == RESULT_OK && result.data != null) {
            startForegroundService(android.content.Intent(this, com.example.xem_video.service.ScreenCaptureService::class.java)
                .putExtra("consent", result.data).apply {
                    if (monitoring != null) putExtra("monitor", true).putExtra("monitor_base", monitoring.first)
                        .putExtra("monitor_device", monitoring.second).putExtra("monitor_token", monitoring.third)
                })
        } else {
            Toast.makeText(this, "Chưa cấp quyền chụp màn hình", Toast.LENGTH_SHORT).show()
            if (monitoring != null) lifecycleScope.launch {
                try { com.example.xem_video.network.RemoteMonitorClient().close(monitoring.first, monitoring.second, monitoring.third) } catch (_: Exception) {}
            }
        }
    }
    fun requestCapturePermission() {
        pendingMonitor = null
        capturePermission.launch(getSystemService(android.media.projection.MediaProjectionManager::class.java).createScreenCaptureIntent())
    }
    fun requestRemoteMonitor() {
        if (requestingMonitor || pendingMonitor != null || com.example.xem_video.network.RemoteMonitorState.sharing.value) return
        requestingMonitor = true
        lifecycleScope.launch {
            try {
                val base = com.example.xem_video.util.AppUtils.getServerIp(this@MainActivity)
                val device = com.example.xem_video.util.AppUtils.getDeviceId(this@MainActivity)
                val token = com.example.xem_video.network.RemoteMonitorClient().open(base, device)
                pendingMonitor = Triple(base, device, token)
                capturePermission.launch(getSystemService(android.media.projection.MediaProjectionManager::class.java).createScreenCaptureIntent())
            } catch (e: Exception) { Toast.makeText(this@MainActivity, "Không mở được chia sẻ: ${e.message}", Toast.LENGTH_LONG).show() }
            finally { requestingMonitor = false }
        }
    }
    override fun onSaveInstanceState(outState: Bundle) {
        pendingMonitor?.let { outState.putString("monitor_base", it.first); outState.putString("monitor_device", it.second); outState.putString("monitor_token", it.third) }
        super.onSaveInstanceState(outState)
    }
    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        if (intent.getBooleanExtra("request_monitor", false)) { intent.removeExtra("request_monitor"); requestRemoteMonitor() }
    }
    private val importTemplate=registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if(uri!=null) try {
            val display=contentResolver.query(uri,arrayOf(OpenableColumns.DISPLAY_NAME),null,null,null)?.use {
                if(it.moveToFirst()) it.getString(0) else "template"
            } ?: "template"
            val bytes=contentResolver.openInputStream(uri)?.use { stream ->
                val output=java.io.ByteArrayOutputStream()
                val buffer=ByteArray(8192)
                while(output.size()<=4*1024*1024) {
                    val count=stream.read(buffer); if(count<0) break
                    output.write(buffer,0,count)
                }
                output.toByteArray()
            } ?: error("Không đọc được ảnh")
            require(bytes.size<=4*1024*1024) { "Ảnh phải nhỏ hơn 4MB" }
            val bounds=BitmapFactory.Options().apply { inJustDecodeBounds=true }
            BitmapFactory.decodeByteArray(bytes,0,bytes.size,bounds)
            require(bounds.outWidth in 1..4096 && bounds.outHeight in 1..4096) { "Kích thước ảnh không hợp lệ" }
            val bitmap=BitmapFactory.decodeByteArray(bytes,0,bytes.size) ?: error("Ảnh không hợp lệ")
            val name=display.substringBeforeLast('.').replace(Regex("[^A-Za-z0-9_-]"),"_").take(80).ifBlank { "template" }+".png"
            val directory=File(filesDir,"templates").apply { mkdirs() }
            try { File(directory,name).outputStream().use { check(bitmap.compress(android.graphics.Bitmap.CompressFormat.PNG,100,it)) } }
            finally { bitmap.recycle() }
            Toast.makeText(this,"Đã nhập ảnh mẫu: "+name,Toast.LENGTH_LONG).show()
        } catch(e: Exception) { Toast.makeText(this,e.message ?: "Không nhập được ảnh",Toast.LENGTH_LONG).show() }
    }
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        requestedOrientation = android.content.pm.ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        savedInstanceState?.getString("monitor_token")?.let { pendingMonitor = Triple(savedInstanceState.getString("monitor_base").orEmpty(), savedInstanceState.getString("monitor_device").orEmpty(), it) }
        setContent {
            Xem_videoTheme {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background,
                ) {
                    MainScreen(onImportTemplate = { importTemplate.launch(arrayOf("image/png","image/jpeg")) },
                        onCapturePermission = { requestCapturePermission() }, onRemoteMonitor = { requestRemoteMonitor() })
                }
            }
        }
        if (intent?.getBooleanExtra("request_monitor", false) == true) { intent.removeExtra("request_monitor"); window.decorView.post { requestRemoteMonitor() } }
    }
}
