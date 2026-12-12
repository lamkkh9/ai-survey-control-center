package com.example.xem_video

import android.content.Intent
import android.graphics.Bitmap
import android.view.accessibility.AccessibilityNodeInfo
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.core.app.ActivityScenario
import com.example.xem_video.service.ScreenCaptureService
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import com.google.android.gms.tasks.Tasks
import kotlinx.coroutines.*
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import java.util.concurrent.TimeUnit

@RunWith(AndroidJUnit4::class)
class Android9CaptureTest {
    @Test fun consentScreenshotAndOcr() = runBlocking {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val context = instrumentation.targetContext
        val activity = ActivityScenario.launch(MainActivity::class.java)
        activity.onActivity { it.requestCapturePermission() }
        // The user accepts Android's screen-capture consent dialog on the physical phone.
        var frame: Bitmap? = null
        withTimeout(180000) {
            while (frame == null) {
                try { frame = ScreenCaptureService.capture() } catch (_: Exception) { delay(500) }
            }
        }
        val bitmap = frame!!
        val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
        try {
            assertTrue(bitmap.width > 0 && bitmap.height > 0)
            val text = Tasks.await(recognizer.process(InputImage.fromBitmap(bitmap, 0)), 30, TimeUnit.SECONDS).text
            assertTrue("OCR thực tế: " + text, text.contains("Android", ignoreCase=true))
            delay(600)
            val second = ScreenCaptureService.capture()
            try { assertEquals(bitmap.width, second.width); assertEquals(bitmap.height, second.height) }
            finally { second.recycle() }
        } finally {
            bitmap.recycle(); recognizer.close()
            context.startService(Intent(context, ScreenCaptureService::class.java).setAction("STOP"))
            activity.close()
        }
    }
}
