package com.example.xem_video

import com.example.xem_video.engine.LiveDiagnostics
import org.junit.Assert.*
import org.junit.Test

class LiveDiagnosticsTest {
    @Test fun monitorRedactsKnownAccountSecretsAndJsonTokens() {
        LiveDiagnostics.remember(mapOf("accounts" to """[{"username":"demo","password":"private-pass","two_fa":"PRIVATESEED"}]"""))
        val message = LiveDiagnostics.redact("POST PRIVATESEED private-pass {\"token\":\"654321\"}")
        assertFalse(message.contains("PRIVATESEED"))
        assertFalse(message.contains("private-pass"))
        assertFalse(LiveDiagnostics.redact("""{"token":"654321"}""").contains("654321"))
        LiveDiagnostics.remember(emptyMap())
    }
    @Test fun monitoringIsDisabledWithoutDebugApplicationOptIn() {
        LiveDiagnostics.enabled = false
        // Must return without invoking Android Log/SystemClock in a plain JVM.
        LiveDiagnostics.emit("synthetic test event", false, false)
    }
}
