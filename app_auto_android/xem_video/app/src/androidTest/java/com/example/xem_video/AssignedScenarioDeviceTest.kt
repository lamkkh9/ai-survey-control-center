package com.example.xem_video

import androidx.test.platform.app.InstrumentationRegistry
import com.example.xem_video.engine.*
import com.example.xem_video.network.DeviceRepository
import com.example.xem_video.network.ScenarioRunClient
import kotlinx.coroutines.runBlocking
import okhttp3.mockwebserver.*
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.util.concurrent.atomic.AtomicInteger

class AssignedScenarioDeviceTest {
    @Test fun assignedDocumentDownloadsRunsHttpLoopSubroutineAndReports() = runBlocking {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val text = instrumentation.context.assets.open("scenario-e2e.json").bufferedReader().use { it.readText() }
        val document = JSONObject(text).put("id", "700")
        val reportCount = AtomicInteger()
        val fullCount = AtomicInteger()
        val server = MockWebServer()
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse {
                val body = when {
                    request.path!!.startsWith("/api/v1/device/get-config/") -> JSONObject().put("status", "success").put("scenario", JSONObject().put("id", "700").put("name", "ASSIGNED FIXTURE").put("document", document).put("use_app_default", false)).toString()
                    request.path!!.startsWith("/api/v1/runs/next/") -> JSONObject().put("run", JSONObject().put("id", "fixture-run").put("scenario_id", "700").put("document", document)).toString()
                    request.path == "/api/v1/scenario/example/data" -> """{"rounds":4}"""
                    request.path == "/api/v1/runs/fixture-run/report" -> {
                        val report = JSONObject(request.body.readUtf8())
                        check(report.getString("status") == "SUCCEEDED")
                        reportCount.incrementAndGet()
                        """{"status":"success"}"""
                    }
                    else -> { fullCount.incrementAndGet(); "{}" }
                }
                return MockResponse().setBody(body)
            }
        }
        server.start()
        try {
            val base = server.url("/").toString().trimEnd('/')
            val assigned = DeviceRepository().getDeviceConfig(base, "DEVICE_TEST")
            assertTrue(assigned.scenario.isAssigned)
            assertEquals("700", assigned.scenario.id)
            val queued = ScenarioRunClient().next(base, "DEVICE_TEST")!!
            assertEquals(assigned.scenario.id, queued.getString("scenario_id"))
            val ctx = ExecutionContext(variables = mutableMapOf("server_ip" to base, "device_id" to "DEVICE_TEST"))
            val host = object : ScenarioHost {
                override suspend fun execute(node: FlowNode, config: Map<String, Any>, context: ExecutionContext) = ScenarioHttp.execute(config, context)
                override suspend fun loadScenario(idOrName: String): FlowDocument = error("Only internal subroutine expected")
                override suspend fun waitMs(ms: Long) {}
            }
            val runner = ScriptRunner(host, FlowParser.parseJson(assigned.scenario.document!!), context = ctx)
            assertTrue(runner.runScript().success)
            assertEquals("6", ctx.variables["sum"])
            ScenarioRunClient().report(base, queued.getString("id"), "DEVICE_TEST", "SUCCEEDED", "Fixture completed")
            assertEquals(1, reportCount.get())
            assertEquals(0, fullCount.get())
        } finally { server.shutdown() }
    }
}
