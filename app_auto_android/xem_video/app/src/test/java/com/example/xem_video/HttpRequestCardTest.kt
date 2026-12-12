package com.example.xem_video

import com.example.xem_video.engine.*
import kotlinx.coroutines.*
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.Assert.*
import org.junit.Test
import java.util.concurrent.TimeUnit

class HttpRequestCardTest {
    private fun config(server: MockWebServer, method: String = "GET") = mapOf<String, Any>(
        "url" to server.url("/endpoint?item=1").toString(), "method" to method,
        "body" to "{\"message\":\"demo\"}", "timeoutMs" to "2000",
        "headers" to listOf(mapOf("name" to "X-Test", "value" to "demo-header")),
        "responseVar" to "RESPONSE", "statusVar" to "STATUS", "missingPath" to "error"
    )

    @Test fun fourMethodsHeadersBodyStatusAndJsonAreActuallyTransmitted() = runBlocking {
        val server = MockWebServer(); server.start()
        try {
            for (method in listOf("GET", "POST", "PUT", "DELETE")) {
                server.enqueue(MockResponse().setBody("{\"data\":{\"username\":\"demo-user\"}}"))
                val ctx = ExecutionContext()
                val cfg = config(server, method) + mapOf("extract" to listOf(mapOf("path" to "data.username", "targetVar" to "USERNAME")))
                assertEquals(method, "THANH_CONG", ScenarioHttp.execute(cfg, ctx).port)
                val request = server.takeRequest(2, TimeUnit.SECONDS)!!
                assertEquals(method, request.method)
                assertEquals("/endpoint?item=1", request.path)
                assertEquals("demo-header", request.getHeader("X-Test"))
                assertEquals(if (method in listOf("POST", "PUT")) cfg["body"] else "", request.body.readUtf8())
                assertEquals("200", ctx.variables["STATUS"])
                assertEquals("demo-user", ctx.variables["USERNAME"])
                assertTrue(ctx.variables["RESPONSE"].toString().contains("demo-user"))
            }
        } finally { server.shutdown() }
    }

    @Test fun nonSuccessStatusPreservesBodyAndDoesNotExtract() = runBlocking {
        val server = MockWebServer(); server.start()
        try {
            server.enqueue(MockResponse().setResponseCode(401).setBody("{\"message\":\"denied\"}"))
            val ctx = ExecutionContext(variables = mutableMapOf("TARGET" to "keep"))
            val result = ScenarioHttp.execute(config(server) + mapOf("extract" to listOf(mapOf("path" to "message", "targetVar" to "TARGET"))), ctx)
            assertEquals("THAT_BAI", result.port)
            assertEquals("401", ctx.variables["STATUS"])
            assertTrue(ctx.variables["RESPONSE"].toString().contains("denied"))
            assertEquals("keep", ctx.variables["TARGET"])
        } finally { server.shutdown() }
    }

    @Test fun timeoutDoesNotReturnSuccessOrKeepPreviousResponse() = runBlocking {
        val server = MockWebServer(); server.start()
        try {
            server.enqueue(MockResponse().setBody("slow").setBodyDelay(400, TimeUnit.MILLISECONDS))
            val ctx = ExecutionContext(variables = mutableMapOf("RESPONSE" to "stale", "STATUS" to "200"))
            val result = ScenarioHttp.execute(config(server) + mapOf("timeoutMs" to "60"), ctx)
            assertEquals("THAT_BAI", result.port)
            assertEquals("", ctx.variables["RESPONSE"])
            assertEquals("", ctx.variables["STATUS"])
        } finally { server.shutdown() }
    }

    @Test fun malformedJsonAndMissingPathUseErrorWireInRunner() = runBlocking {
        val server = MockWebServer(); server.start()
        try {
            for (body in listOf("not-json", "{}")) {
                server.enqueue(MockResponse().setBody(body))
                val cfg = config(server) + mapOf("extract" to listOf(mapOf("path" to "username", "targetVar" to "USERNAME")))
                val doc = FlowDocument(listOf(FlowNode("s", "START"), FlowNode("request", "HTTP_REQUEST", NodeData(config = cfg)), FlowNode("error", "LOG", NodeData(config = mapOf("text" to "HANDLED_ERROR"))), FlowNode("end", "END")),
                    listOf(FlowEdge(source = "s", target = "request"), FlowEdge(source = "request", target = "error", sourceHandle = "ERROR"), FlowEdge(source = "error", target = "end")))
                val host = object : ScenarioHost {
                    override suspend fun execute(node: FlowNode, config: Map<String, Any>, context: ExecutionContext) = ScenarioHttp.execute(config, context)
                    override suspend fun loadScenario(idOrName: String): FlowDocument = error("Not used")
                    override suspend fun waitMs(ms: Long) {}
                }
                val logs = mutableListOf<String>()
                assertTrue(ScriptRunner(host, doc).runScript(onLog = { logs.add(it) }).success)
                assertTrue(logs.contains("HANDLED_ERROR"))
            }
        } finally { server.shutdown() }
    }

    @Test fun noContentIsSuccessWhenNoExtractionIsRequested() = runBlocking {
        val server = MockWebServer(); server.start()
        try {
            server.enqueue(MockResponse().setResponseCode(204))
            val ctx = ExecutionContext()
            assertEquals("THANH_CONG", ScenarioHttp.execute(config(server), ctx).port)
            assertEquals("204", ctx.variables["STATUS"])
        } finally { server.shutdown() }
    }

    @Test fun cancellationStopsWaitingWithoutReportingSuccess() = runBlocking {
        val server = MockWebServer(); server.start()
        try {
            server.enqueue(MockResponse().setBody("slow").setBodyDelay(600, TimeUnit.MILLISECONDS))
            var returned = false
            val job = launch { ScenarioHttp.execute(config(server), ExecutionContext()); returned = true }
            withContext(Dispatchers.IO) { assertNotNull(server.takeRequest(2, TimeUnit.SECONDS)) }
            job.cancelAndJoin()
            assertTrue(job.isCancelled)
            assertFalse(returned)
        } finally { server.shutdown() }
    }

    @Test fun oversizedResponseIsRejected() = runBlocking {
        val server = MockWebServer(); server.start()
        try {
            server.enqueue(MockResponse().setBody("x".repeat(4 * 1024 * 1024 + 1)))
            val ctx = ExecutionContext()
            try { ScenarioHttp.execute(config(server) + mapOf("timeoutMs" to "5000"), ctx); fail("Oversized response accepted") }
            catch (error: ActionException) { assertTrue(error.message!!.contains("4MB")) }
            assertEquals("", ctx.variables["RESPONSE"])
        } finally { server.shutdown() }
    }

    @Test fun runnerResolvesUrlHeaderBodyAndExtractionVariables() = runBlocking {
        val server = MockWebServer(); server.start()
        try {
            server.enqueue(MockResponse().setBody("{\"users\":[{\"name\":\"first\"},{\"name\":\"second\"}]}"))
            val cfg = config(server, "POST") + mapOf(
                "url" to "{{BASE}}item/{{ID}}", "body" to "{\"user\":\"{{USERNAME}}\"}",
                "headers" to listOf(mapOf("name" to "Authorization", "value" to "Bearer {{TOKEN}}")),
                "extract" to listOf(mapOf("path" to "users[{{INDEX}}].name", "targetVar" to "RESULT"))
            )
            val doc = FlowDocument(listOf(FlowNode("s", "START"), FlowNode("request", "HTTP_REQUEST", NodeData(config = cfg)), FlowNode("end", "END")),
                listOf(FlowEdge(source = "s", target = "request"), FlowEdge(source = "request", target = "end", sourceHandle = "THANH_CONG")),
                listOf(FlowVariable("BASE", "Static", server.url("/").toString()), FlowVariable("ID", "Static", "42"), FlowVariable("USERNAME", "Static", "demo-user"), FlowVariable("TOKEN", "Static", "fake-token"), FlowVariable("INDEX", "Static", "1")))
            val host = object : ScenarioHost {
                override suspend fun execute(node: FlowNode, config: Map<String, Any>, context: ExecutionContext) = ScenarioHttp.execute(config, context)
                override suspend fun loadScenario(idOrName: String): FlowDocument = error("Not used")
                override suspend fun waitMs(ms: Long) {}
            }
            val runner = ScriptRunner(host, doc)
            assertTrue(runner.runScript().success)
            val request = server.takeRequest(2, TimeUnit.SECONDS)!!
            assertEquals("/item/42", request.path)
            assertEquals("Bearer fake-token", request.getHeader("Authorization"))
            assertEquals("{\"user\":\"demo-user\"}", request.body.readUtf8())
            assertEquals("second", runner.context.variables["RESULT"])
        } finally { server.shutdown() }
    }
}
