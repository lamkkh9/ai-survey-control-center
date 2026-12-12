package com.example.xem_video

import com.example.xem_video.engine.*
import org.junit.Assert.*
import org.junit.Test

class LaunchActionsTest {
    @Test fun legacyAppLaunchKeepsActivityAndIgnoresUnusedUrl() {
        val ctx = ExecutionContext()
        ctx.declaredVariables.add("unused")
        val cfg = ScenarioValues.resolveConfig(mapOf("package" to "com.example.app", "activity" to ".MainActivity", "deeplink" to "{{unused}}"), ctx, "LAUNCH_APP")
        val plan = LaunchActions.plan(cfg)
        assertEquals(".MainActivity", plan.activity)
        assertNull(plan.deeplink)
    }
    @Test fun deeplinkResolvesVariablesAndIgnoresUnusedActivity() {
        val ctx = ExecutionContext()
        ctx.declaredVariables.addAll(listOf("url", "unused"))
        ctx.variables["url"] = "demo://video/123?source=auto&name=A%20B"
        val cfg = ScenarioValues.resolveConfig(mapOf("package" to "com.example.app", "launchMode" to "deeplink", "deeplink" to "{{url}}", "activity" to "{{unused}}"), ctx, "LAUNCH_APP")
        val plan = LaunchActions.plan(cfg)
        assertEquals(ctx.variables["url"], plan.deeplink)
        assertEquals("", plan.activity)
        assertEquals("com.example.app", plan.packageName)
    }
    @Test fun malformedOrEmptyDeeplinkFailsInsteadOfLaunchingHome() {
        listOf("", "example.com/video", "https://", "demo://video/a b", "demo://video/%ZZ").forEach { url ->
            assertThrows("URL: " + url, Exception::class.java) {
                LaunchActions.plan(mapOf("package" to "com.example.app", "launchMode" to "deeplink", "deeplink" to url))
            }
        }
    }
}
