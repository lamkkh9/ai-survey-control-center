package com.example.xem_video

import android.app.UiAutomation
import android.os.Bundle
import android.view.accessibility.AccessibilityNodeInfo
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.example.xem_video.engine.*
import kotlinx.coroutines.*
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class IndexedOtpInputTest {
    @Test fun indexedLocatorsTypeIntoSixSeparateRealInputs() = runBlocking {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val automation = instrumentation.getUiAutomation(UiAutomation.FLAG_DONT_SUPPRESS_ACCESSIBILITY_SERVICES)
        val activity = ActivityScenario.launch(OtpFixtureActivity::class.java)
        try {
            withTimeout(10000) {
                while (automation.rootInActiveWindow?.let {
                    AutomationEngine.findAllNodesByLocator(it, mapOf("kind" to "xpath", "value" to "//android.widget.EditText")).size
                } != 6) delay(100)
            }
            for (index in 1..6) {
                val ctx = ExecutionContext(variables = mutableMapOf("otp_number" to index.toString(), "otp_split" to index.toString()))
                val resolved = ScenarioValues.resolveConfig(mapOf("locator" to mapOf("kind" to "xpath", "value" to "(//android.widget.EditText)[{{otp_number}}]"), "text" to "{{otp_split}}"), ctx, "TYPE_TEXT")
                val root = automation.rootInActiveWindow ?: error("Fixture window missing")
                val matches = AutomationEngine.findAllNodesByLocator(root, resolved.getValue("locator"))
                assertEquals(1, matches.size)
                assertEquals("otp-slot-$index", matches.single().contentDescription.toString())
                assertTrue(matches.single().performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, Bundle().apply {
                    putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, resolved["text"].toString())
                }))
                withTimeout(3000) {
                    while (AutomationEngine.findAllNodesByLocator(automation.rootInActiveWindow!!, resolved.getValue("locator")).single().text?.toString() != index.toString()) delay(50)
                }
            }
            val root = automation.rootInActiveWindow ?: error("Fixture window missing")
            val all = AutomationEngine.findAllNodesByLocator(root, mapOf("kind" to "xpath", "value" to "//android.widget.EditText"))
            assertEquals((1..6).map(Int::toString), all.map { it.text.toString() })
            assertEquals("otp-slot-3", AutomationEngine.findAllNodesByLocator(root, "(//android.widget.EditText)[3]").single().contentDescription.toString())
            assertEquals("otp-slot-2", AutomationEngine.findAllNodesByLocator(root, mapOf("kind" to "xpath", "value" to "//android.widget.EditText[2]")).single().contentDescription.toString())
            assertTrue(AutomationEngine.findAllNodesByLocator(root, mapOf("kind" to "xpath", "value" to "(//android.widget.EditText)[7]")).isEmpty())
            assertNull(AutomationEngine.findNodeByXPath(root, "(//android.widget.EditText)[7]"))
            assertEquals("otp-slot-4", AutomationEngine.findNodeByXPath(root, "(//android.widget.EditText)[4]")?.contentDescription.toString())
            assertTrue(AutomationEngine.findAllNodesByLocator(root, mapOf("kind" to "xpath", "value" to "//android.widget.EditText[@content-desc='missing']")).isEmpty())
            delay(200)
            val screenshot = automation.takeScreenshot() ?: error("Không chụp được màn hình kiểm thử")
            instrumentation.targetContext.openFileOutput("otp-indexed-proof.png", android.content.Context.MODE_PRIVATE).use {
                check(screenshot.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it))
            }
            screenshot.recycle()
        } finally { activity.close() }
    }
}
