package com.example.xem_video

import android.content.Intent
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.example.xem_video.engine.LaunchActions
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class DeeplinkIntentTest {
    @Test fun userUrlBuildsScopedViewIntentOnDevice() {
        val url = "demo://video/123?source=auto&name=A%20B"
        val intent = LaunchActions.intent(LaunchActions.plan(mapOf("package" to "com.example.app", "launchMode" to "deeplink", "deeplink" to url)))!!
        assertEquals(Intent.ACTION_VIEW, intent.action)
        assertEquals(url, intent.dataString)
        assertEquals("com.example.app", intent.`package`)
        assertNull(intent.component)
        assertTrue(intent.flags and Intent.FLAG_ACTIVITY_NEW_TASK != 0)
        val missing = LaunchActions.intent(LaunchActions.plan(mapOf("package" to "com.example.nonexistent.deeplinktest", "launchMode" to "deeplink", "deeplink" to url)))!!
        assertThrows(android.content.ActivityNotFoundException::class.java) {
            InstrumentationRegistry.getInstrumentation().targetContext.startActivity(missing)
        }
    }
}
