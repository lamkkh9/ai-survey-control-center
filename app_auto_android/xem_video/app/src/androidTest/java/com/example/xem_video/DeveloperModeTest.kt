package com.example.xem_video

import com.example.xem_video.network.DeviceRepository
import com.example.xem_video.util.DeveloperUnlockGesture
import kotlinx.coroutines.runBlocking
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.Assert.*
import org.junit.Test

class DeveloperModeTest {
    @Test fun exactlyNineTapsAndPauseResetsGesture() {
        val gesture = DeveloperUnlockGesture()
        repeat(8) { assertFalse(gesture.tap(10000L + it * 100)) }
        assertTrue(gesture.tap(10800))
        assertEquals(0, gesture.count)
        repeat(4) { assertFalse(gesture.tap(20000L + it * 100)) }
        assertFalse(gesture.tap(24000))
        assertEquals(1, gesture.count)
    }

    @Test fun lockedRepositoryNeverRequestsFullCatalog() = runBlocking {
        val server = MockWebServer()
        server.start()
        try {
            val repository = DeviceRepository()
            val blocked = repository.fetchFullScenarios(server.url("/").toString())
            assertEquals("error", blocked.status)
            assertEquals(0, server.requestCount)
            server.enqueue(MockResponse().setBody("""{"status":"success","data":[{"id":"7","name":"Dev choice","document":{"schemaVersion":2,"nodes":[],"edges":[],"variables":[]}}]}"""))
            val allowed = repository.fetchFullScenarios(server.url("/").toString(), developerMode = true)
            assertEquals("success", allowed.status)
            assertEquals("7", allowed.data.single().id)
            assertEquals("/api/v1/scenario/list-full", server.takeRequest().path)
        } finally { server.shutdown() }
    }

    @Test fun normalConfigContainsOnlyAssignmentAndNullDoesNotBecomeBuiltin() = runBlocking {
        val server = MockWebServer()
        server.start()
        try {
            val repository = DeviceRepository()
            server.enqueue(MockResponse().setBody("""{"status":"success","accounts":[],"scenario":{"id":"7","name":"Web choice","use_app_default":false,"document":{"schemaVersion":2,"nodes":[],"edges":[],"variables":[]}}}"""))
            val assigned = repository.getDeviceConfig(server.url("/").toString(), "device")
            assertTrue(assigned.scenario.isAssigned)
            assertFalse(assigned.scenario.useAppDefault)
            assertEquals("7", assigned.scenario.id)
            server.enqueue(MockResponse().setBody("""{"status":"success","accounts":[],"scenario":null}"""))
            val missing = repository.getDeviceConfig(server.url("/").toString(), "device")
            assertFalse(missing.scenario.isAssigned)
            assertFalse(missing.scenario.useAppDefault)
            assertEquals(2, server.requestCount)
            repeat(2) { assertTrue(server.takeRequest().path!!.startsWith("/api/v1/device/get-config/")) }
        } finally { server.shutdown() }
    }
}
