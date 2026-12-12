package com.example.xem_video

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import androidx.test.platform.app.InstrumentationRegistry
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import org.junit.Assert.*
import org.junit.Test
import java.util.concurrent.TimeUnit

class OffscreenOcrTest {
    @Test fun bundledOcrRecognizesRenderedImageWithoutScreenshotPermission() {
        val bitmap = Bitmap.createBitmap(1000, 240, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        canvas.drawColor(Color.WHITE)
        canvas.drawText("ANDROID TEST 123", 40f, 140f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.BLACK; textSize = 72f })
        val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
        try {
            val text = Tasks.await(recognizer.process(InputImage.fromBitmap(bitmap, 0)), 30, TimeUnit.SECONDS).text.uppercase()
            assertTrue(text, text.contains("ANDROID"))
            assertTrue(text, text.contains("123"))
        } finally { recognizer.close(); bitmap.recycle() }
    }
}
