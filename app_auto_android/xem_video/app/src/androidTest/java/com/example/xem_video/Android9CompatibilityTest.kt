package com.example.xem_video

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import android.os.Build
import android.os.ParcelFileDescriptor
import com.example.xem_video.engine.*
import hev.htproxy.TProxyService
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File

@RunWith(AndroidJUnit4::class)
class Android9CompatibilityTest {
    @Test fun nativeTunnelLoadsAndStopsOnDevice() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val file = File(context.cacheDir, "native-compat-test.yml")
        file.writeText("tunnel:\n  mtu: 1500\n  ipv4: 198.18.0.1\nsocks5:\n  address: 127.0.0.1\n  port: 9\nmisc:\n  log-level: error\n")
        val pipe = ParcelFileDescriptor.createPipe()
        try {
            // A pipe tests native initialization, not packet forwarding through a VPN.
            assertTrue(TProxyService.TProxyStartService(file.path, pipe[0].fd))
            Thread.sleep(200)
            TProxyService.TProxyGetStats()
            TProxyService.TProxyStopService()
            assertFalse(TProxyService.TProxyIsRunning())
        } finally {
            TProxyService.TProxyStopService()
            pipe.forEach { it.close() }
            file.delete()
        }
    }
    @Test fun graphRunsOnDevice() = runBlocking {
        val context = ExecutionContext()
        val nodes = listOf(
            FlowNode("start", "START"),
            FlowNode("assign", "COUNTER", NodeData(config=mapOf("targetVar" to "sum", "op" to "=", "value" to "0"))),
            FlowNode("end", "END")
        )
        val host = object : ScenarioHost {
            override suspend fun execute(node: FlowNode, config: Map<String,Any>, context: ExecutionContext) = CardResult()
            override suspend fun loadScenario(idOrName: String): FlowDocument = error("unused")
        }
        val document = FlowDocument(nodes, listOf(FlowEdge(source="start", target="assign"), FlowEdge(source="assign", target="end")))
        val result = ScriptRunner(host, document, context=context).runScript()
        assertTrue("API " + Build.VERSION.SDK_INT + ": " + result.error, result.success)
        assertEquals("0", context.variables["sum"])
    }
    @Test fun exampleHttpLoopAndSubroutineEndToEnd() = runBlocking {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val document = FlowParser.parseJson(instrumentation.context.assets.open("scenario-e2e.json").bufferedReader().use { it.readText() })
        val context = ExecutionContext()
        context.variables["server_ip"] = "http://127.0.0.1:18769"
        context.variables["device_id"] = "ANDROID9_DEVICE_TEST"
        val logs = mutableListOf<String>()
        val host = object : ScenarioHost {
            override suspend fun execute(node: FlowNode, config: Map<String,Any>, context: ExecutionContext): CardResult {
                check(node.type == "HTTP_REQUEST")
                return ScenarioHttp.execute(config, context)
            }
            override suspend fun loadScenario(idOrName: String): FlowDocument = error("unused")
        }
        val result = ScriptRunner(host, document, context=context).runScript(onLog={ logs.add(it) })
        assertTrue(result.error, result.success)
        assertEquals("6", context.variables["sum"])
        assertTrue(logs.any { it.contains("E2E_OK") && it.contains("sum=6") })
    }
}
