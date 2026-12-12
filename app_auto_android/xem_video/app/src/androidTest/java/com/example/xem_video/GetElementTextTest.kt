package com.example.xem_video

import android.app.UiAutomation
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.core.app.ActivityScenario
import com.example.xem_video.engine.*
import com.example.xem_video.service.AutoClickService
import kotlinx.coroutines.*
import org.json.JSONArray
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class GetElementTextTest {
    @Test fun actualCardKeepsRepeatedMatchesAndNeverReadsOutsideLocator() = runBlocking {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val automation = instrumentation.getUiAutomation(UiAutomation.FLAG_DONT_SUPPRESS_ACCESSIBILITY_SERVICES)
        val activity = ActivityScenario.launch(GetTextFixtureActivity::class.java)
        try {
            withTimeout(20000) {
                while (automation.rootInActiveWindow?.packageName?.toString() != "com.example.xem_video") delay(200)
            }
            val findMatches: (Any) -> List<android.view.accessibility.AccessibilityNodeInfo> = { locator ->
                automation.rootInActiveWindow?.let { AutomationEngine.findAllNodesByLocator(it, locator) } ?: emptyList()
            }
            val cfg = mapOf<String, Any>(
                "locator" to mapOf("kind" to "resourceIdPattern", "value" to "com.example.xem_video:id/get_text_*", "className" to "android.widget.TextView"),
                "resultMode" to "all", "timeoutMs" to 3000L, "scanIntervalMs" to 50L
            )
            val output = JSONArray(AutomationEngine.readElementText(cfg, findMatches))
            assertEquals(output.toString(), 4, output.length())
            assertEquals(listOf("same", "same", "other", ""), (0 until output.length()).map { output.getString(it) })
            assertEquals("same", AutomationEngine.readElementText(cfg + ("resultMode" to "first"), findMatches))
            var failed = false
            try {
                AutomationEngine.readElementText(cfg + mapOf("locator" to mapOf("kind" to "resourceId", "value" to "com.example.xem_video:id/missing_locator"), "timeoutMs" to 200L), findMatches)
            } catch (_: ActionException) { failed = true }
            assertTrue("Không tìm thấy locator phải lỗi, không trả text toàn màn hình", failed)
        } finally { activity.close() }
    }
}
