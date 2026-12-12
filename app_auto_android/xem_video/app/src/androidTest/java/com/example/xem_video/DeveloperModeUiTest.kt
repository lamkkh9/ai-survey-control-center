package com.example.xem_video

import android.app.UiAutomation
import android.content.Context
import android.graphics.Rect
import android.os.SystemClock
import android.view.InputDevice
import android.view.MotionEvent
import androidx.lifecycle.ViewModelProvider
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.example.xem_video.util.AppUtils
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import java.util.concurrent.atomic.AtomicInteger

@RunWith(AndroidJUnit4::class)
class DeveloperModeUiTest {
    private fun awaitCondition(test: () -> Boolean) {
        val end = SystemClock.uptimeMillis() + 15000
        while (SystemClock.uptimeMillis() < end) {
            if (test()) return
            Thread.sleep(100)
        }
        assertTrue("Condition timed out on device", test())
    }

    @Test fun nineRealTapsUnlockCatalogAndLockReturnsToWebSelection() {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val context = instrumentation.targetContext
        val preferences = context.getSharedPreferences("device_prefs", Context.MODE_PRIVATE)
        val saved = preferences.all.mapValues { if (it.value is Set<*>) (it.value as Set<*>).toSet() else it.value }
        val server = MockWebServer()
        val fullRequests = AtomicInteger()
        val document = """{"schemaVersion":2,"name":"Fixture","nodes":[{"id":"s","type":"START"},{"id":"end","type":"END","config":{}}],"edges":[{"id":"e","from":"s","fromPort":"TRUE","to":"end"}],"variables":[]}"""
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse {
                val body = when {
                    request.path!!.startsWith("/api/v1/device/get-config/") -> """{"status":"success","accounts":[],"scenario":{"id":"700","name":"WEB FIXTURE","use_app_default":false,"document":$document}}"""
                    request.path == "/api/v1/scenario/list-full" -> { fullRequests.incrementAndGet(); """{"status":"success","data":[{"id":"701","name":"DEV FIXTURE","document":$document}]}""" }
                    request.path!!.startsWith("/api/v1/runs/next/") -> """{"run":null}"""
                    else -> """{"status":"success"}"""
                }
                return MockResponse().setHeader("Content-Type", "application/json").setBody(body)
            }
        }
        server.start()
        var activity: ActivityScenario<MainActivity>? = null
        try {
            AppUtils.saveServerIp(context, server.url("/").toString())
            AppUtils.setDeviceRegisteredLocally(context, true)
            AppUtils.setDevModeUnlocked(context, false)
            AppUtils.saveCachedScenarios(context, emptyList())
            AppUtils.saveSelectedScenarioId(context, "")
            val ui = instrumentation.getUiAutomation(UiAutomation.FLAG_DONT_SUPPRESS_ACCESSIBILITY_SERVICES)
            activity = ActivityScenario.launch(MainActivity::class.java)
            var viewModel: MainViewModel? = null
            activity.onActivity { viewModel = ViewModelProvider(it)[MainViewModel::class.java] }
            awaitCondition { viewModel?.uiState?.value?.assignedScenarioName == "WEB FIXTURE" }
            assertEquals(0, fullRequests.get())
            assertFalse(AppUtils.isDevModeUnlocked(context))
            fun tapStatus() {
                var bounds: Rect? = null
                awaitCondition {
                    val roots = listOfNotNull(ui.rootInActiveWindow) + ui.windows.mapNotNull { it.root }
                    val pending = java.util.ArrayDeque(roots)
                    var found: android.view.accessibility.AccessibilityNodeInfo? = null
                    while (pending.isNotEmpty()) {
                        val current = pending.removeFirst()
                        if (current.isVisibleToUser && (current.text?.toString().orEmpty() + current.contentDescription?.toString().orEmpty()).contains("Trạng thái kịch bản")) { found = current; break }
                        for (index in 0 until current.childCount) current.getChild(index)?.let { pending.add(it) }
                    }
                    val node = found ?: return@awaitCondition false
                    bounds = Rect().also { node.getBoundsInScreen(it) }
                    bounds!!.width() > 0
                }
                val rect = bounds!!
                val time = SystemClock.uptimeMillis()
                for (action in listOf(MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP)) {
                    val event = MotionEvent.obtain(time, SystemClock.uptimeMillis(), action, rect.exactCenterX(), rect.exactCenterY(), 0)
                    event.source = InputDevice.SOURCE_TOUCHSCREEN
                    ui.injectInputEvent(event, true)
                    event.recycle()
                }
                Thread.sleep(150)
            }
            repeat(8) { tapStatus() }
            assertFalse(AppUtils.isDevModeUnlocked(context))
            assertEquals(0, fullRequests.get())
            tapStatus()
            awaitCondition { AppUtils.isDevModeUnlocked(context) && viewModel!!.uiState.value.dynamicScenarios.any { it.id == "701" } }
            assertTrue(fullRequests.get() > 0)
            activity.onActivity { viewModel!!.selectDynamicScenario(context, "701") }
            assertEquals("701", AppUtils.getSelectedScenarioId(context))
            repeat(9) { tapStatus() }
            awaitCondition { !AppUtils.isDevModeUnlocked(context) && viewModel!!.uiState.value.selectedScenarioId.isEmpty() }
            assertEquals("WEB FIXTURE", viewModel!!.uiState.value.assignedScenarioName)
            val calls = fullRequests.get()
            Thread.sleep(500)
            assertEquals(calls, fullRequests.get())
        } finally {
            activity?.close()
            val editor = preferences.edit().clear()
            saved.forEach { (key, value) -> when (value) {
                is String -> editor.putString(key, value)
                is Boolean -> editor.putBoolean(key, value)
                is Int -> editor.putInt(key, value)
                is Long -> editor.putLong(key, value)
                is Float -> editor.putFloat(key, value)
                is Set<*> -> editor.putStringSet(key, value.filterIsInstance<String>().toSet())
            } }
            editor.commit()
            server.shutdown()
        }
    }
}
