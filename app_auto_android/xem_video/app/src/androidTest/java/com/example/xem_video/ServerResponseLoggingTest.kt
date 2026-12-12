package com.example.xem_video

import androidx.test.platform.app.InstrumentationRegistry
import com.example.xem_video.util.AppUtils
import com.example.xem_video.service.AutoClickService
import org.junit.Assert.*
import org.junit.Test

class ServerResponseLoggingTest {
    @Test fun responseLoggingDefaultsOffAndCanBePersisted() {
        val context = InstrumentationRegistry.getInstrumentation().context
        context.getSharedPreferences("device_prefs", 0).edit().remove("server_response_logs").commit()
        assertFalse(AppUtils.isServerResponseLoggingEnabled(context))
        AppUtils.setServerResponseLoggingEnabled(context, true)
        assertTrue(AppUtils.isServerResponseLoggingEnabled(context))
        AppUtils.setServerResponseLoggingEnabled(context, false)
        assertFalse(AppUtils.isServerResponseLoggingEnabled(context))
    }

    @Test fun turningOffRemovesPayloadsButPreservesStepsAndErrors() {
        AutoClickService.clearLogs()
        AutoClickService.addLog("Response Server [Get-Config]: {demo}")
        AutoClickService.addLog("Bước 1 START")
        AutoClickService.addLog("ERROR missing element")
        AutoClickService.removeServerResponseLogs()
        assertEquals(2, AutoClickService.logs.value.size)
        assertTrue(AutoClickService.logs.value.any { it.contains("Bước 1") })
        assertTrue(AutoClickService.logs.value.any { it.contains("ERROR") })
        AutoClickService.clearLogs()
    }
}
