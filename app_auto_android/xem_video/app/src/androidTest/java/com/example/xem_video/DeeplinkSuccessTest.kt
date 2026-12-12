package com.example.xem_video

import androidx.test.platform.app.InstrumentationRegistry
import com.example.xem_video.engine.LaunchActions
import org.junit.Assert.*
import org.junit.Test

class DeeplinkSuccessTest {
    @Test fun scopedDeeplinkReallyOpensMatchingAndroidActivity() {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val uri = "scenario-test://fixture/item/42?from=automation"
        DeeplinkFixtureActivity.lastUri = null
        val intent = LaunchActions.intent(LaunchActions.plan(mapOf("package" to "com.example.xem_video", "launchMode" to "deeplink", "deeplink" to uri)))!!
        try {
            instrumentation.targetContext.startActivity(intent)
            val deadline = android.os.SystemClock.uptimeMillis() + 5000
            while (DeeplinkFixtureActivity.lastUri == null && android.os.SystemClock.uptimeMillis() < deadline) Thread.sleep(100)
            assertEquals(uri, DeeplinkFixtureActivity.lastUri)
        } finally { instrumentation.runOnMainSync { DeeplinkFixtureActivity.instance?.finish() } }
    }
}
