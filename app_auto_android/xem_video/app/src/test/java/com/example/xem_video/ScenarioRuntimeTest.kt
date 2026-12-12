package com.example.xem_video

import com.example.xem_video.engine.*
import kotlinx.coroutines.*
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.io.File

class ScenarioRuntimeTest {
    private val vectors get()=JSONObject(File("../../../src/scenario-test-vectors.json").readText())
    private fun context(obj: JSONObject): ExecutionContext {
        val ctx=ExecutionContext()
        obj.keys().forEach { key -> ctx.declaredVariables.add(key); if(!obj.isNull(key)) ctx.variables[key]=obj.get(key).toString() }
        return ctx
    }
    private fun equivalent(expected: String,actual: String) {
        if(expected.startsWith("{") || expected.startsWith("[")) {
            fun canonical(value: Any?): String = when(value) {
                is JSONObject -> value.keys().asSequence().sorted().joinToString(",","{","}") { it+":"+canonical(value.get(it)) }
                is org.json.JSONArray -> (0 until value.length()).joinToString(",","[","]") { canonical(value.get(it)) }
                else -> value.toString()
            }
            val parsed=try { ScenarioValues.json(expected) to ScenarioValues.json(actual) } catch(_: Exception) { null }
            if(parsed==null) assertEquals(expected,actual) else assertEquals(canonical(parsed.first),canonical(parsed.second))
        } else assertEquals(expected,actual)
    }
    @Test fun interpolationVectors() {
        FlowParser.objects(vectors.getJSONArray("interpolate")).forEach { row ->
            val ctx=context(row.getJSONObject("vars"))
            if(row.has("error")) assertThrows(Exception::class.java) { ScenarioValues.resolve(row.getString("text"),ctx) }
            else assertEquals(row.getString("expect"),ScenarioValues.resolve(row.getString("text"),ctx))
        }
    }
    @Test fun counterVectors() {
        FlowParser.objects(vectors.getJSONArray("counter")).forEach { row ->
            val current=if(row.isNull("current")) null else row.get("current").toString()
            if(row.has("error")) assertThrows(Exception::class.java) { ScenarioValues.counter(row.getString("name"),current,row.getString("op"),row.getString("value")) }
            else assertEquals(row.getString("expect"),ScenarioValues.counter(row.getString("name"),current,row.getString("op"),row.getString("value")))
        }
    }
    @Test fun comparisonAndConditionVectors() {
        FlowParser.objects(vectors.getJSONArray("compare")).forEach { row -> assertEquals(row.getBoolean("expect"),ScenarioValues.compare(row.getString("left"),row.getString("op"),row.getString("right"))) }
        FlowParser.objects(vectors.getJSONArray("conditions")).forEach { row ->
            val action={ ScenarioValues.conditions(FlowParser.jsonMap(row),context(row.getJSONObject("vars"))) }
            if(row.has("error")) assertThrows(Exception::class.java) { action() } else assertEquals(row.getBoolean("expect"),action())
        }
    }
    @Test fun pathAndExtractionVectors() {
        FlowParser.objects(vectors.getJSONArray("path")).forEach { row ->
            val action={ ScenarioValues.stringify(ScenarioValues.path(row.get("json"),row.getString("path"))) }
            if(row.has("error")) assertThrows(Exception::class.java) { action() } else equivalent(row.getString("expect"),action())
        }
        FlowParser.objects(vectors.getJSONArray("extract")).forEach { row ->
            val ctx=context(row.getJSONObject("vars"))
            ScenarioValues.extract(row.get("json"),FlowParser.jsonMap(row)["rows"],ctx)
            row.getJSONObject("expect").keys().forEach { key -> equivalent(row.getJSONObject("expect").getString(key),ctx.variables[key].toString()) }
        }
    }
    private class Host: ScenarioHost {
        val calls=mutableListOf<String>()
        override suspend fun execute(node: FlowNode,config: Map<String,Any>,context: ExecutionContext): CardResult { calls.add(node.type); return CardResult() }
        override suspend fun loadScenario(idOrName: String): FlowDocument = error("Không có kịch bản")
        override suspend fun waitMs(ms: Long) {}
    }
    private fun node(id: String,type: String,cfg: Map<String,Any> = emptyMap())=FlowNode(id,type,NodeData(config=cfg))
    private fun edge(a: String,b: String,port: String="TRUE")=FlowEdge(source=a,target=b,sourceHandle=port)
    @Test fun loopSubroutineReturnsToCaller() = runBlocking {
        val doc=FlowDocument(listOf(node("s","START"),node("init","COUNTER",mapOf("targetVar" to "sum","op" to "=","value" to "0")),
            node("for","LOOP_FOR",mapOf("count" to "3","indexVar" to "i","startAt" to "0")),
            node("call","CALL_SCENARIO",mapOf("targetType" to "subroutine","subroutine" to "add","inheritVariables" to true)),
            node("sub","SUB_START",mapOf("name" to "add")),node("plus","COUNTER",mapOf("targetVar" to "sum","op" to "+","value" to "{{i}}")),node("return","RETURN"),node("end","END")),
            listOf(edge("s","init"),edge("init","for"),edge("for","call","LAP"),edge("call","for"),edge("for","end","XONG"),edge("sub","plus"),edge("plus","return")))
        val runner=ScriptRunner(Host(),doc)
        assertTrue(runner.runScript().success); assertEquals("3",runner.context.variables["sum"])
    }
    @Test fun errorsNeverFallbackToSuccessPort() = runBlocking {
        val host=Host()
        val doc=FlowDocument(listOf(node("s","START"),node("bad","COUNTER",mapOf("targetVar" to "n","op" to "/","value" to "0")),node("home","KEY_HOME")),listOf(edge("s","bad"),edge("bad","home")))
        assertFalse(ScriptRunner(host,doc).runScript().success); assertTrue(host.calls.isEmpty())
    }
    @Test fun strictJsonRejectsLenientAndroidSyntax() {
        listOf("{a:1}","{'a':1}","[1,]","true trailing","01").forEach { assertThrows(Exception::class.java) { StrictJson.validate(it) } }
        StrictJson.validate("{\"a\":[true,null,1e3]}")
    }
    @Test fun hiddenInputsAreNeverEvaluated() {
        val ctx=ExecutionContext(declaredVariables=mutableSetOf("unset"))
        assertFalse(ScenarioValues.resolveConfig(mapOf("doType" to false,"text" to "{{unset}}"),ctx,"TYPE_TEXT").containsKey("text"))
        assertFalse(ScenarioValues.resolveConfig(mapOf("target" to "coordPoint","locator" to mapOf("value" to "{{unset}}")),ctx,"TAP").containsKey("locator"))
        assertFalse(ScenarioValues.resolveConfig(mapOf("method" to "GET","body" to "{{unset}}"),ctx,"HTTP_REQUEST").containsKey("body"))
    }
    @Test fun httpActuallySendsBodyAndRoutesStatus() = runBlocking {
        val server=MockWebServer(); server.start()
        try {
            server.enqueue(MockResponse().setBody("{\"answer\":42}"))
            val ctx=ExecutionContext()
            val cfg=mapOf<String,Any>("url" to server.url("/test").toString(),"method" to "POST","body" to "hello","responseVar" to "body","statusVar" to "status","extract" to listOf(mapOf("path" to "answer","targetVar" to "answer")))
            assertEquals("THANH_CONG",ScenarioHttp.execute(cfg,ctx).port)
            assertEquals("42",ctx.variables["answer"]); assertEquals("hello",server.takeRequest().body.readUtf8())
            server.enqueue(MockResponse().setResponseCode(503).setBody("unavailable"))
            assertEquals("THAT_BAI",ScenarioHttp.execute(cfg,ctx).port); assertEquals("503",ctx.variables["status"])
        } finally { server.shutdown() }
    }
    @Test fun allWebCardsAreRegistered() {
        val schema=JSONObject(File("../../../src/scenario.schema.json").readText())
        val types=schema.getJSONObject("properties").getJSONObject("nodes").getJSONObject("items").getJSONObject("properties").getJSONObject("type").getJSONArray("enum")
        assertEquals(36,ScenarioContract.types.size)
        assertEquals((0 until types.length()).map { types.getString(it) }.toSet(),ScenarioContract.types+"START")
    }
    @Test fun splitCursorAndFilterAreStateful() = runBlocking {
        val split=mapOf<String,Any>("source" to " a|one\n\nb|two\n", "delimiter" to "|","fields" to listOf(mapOf("varName" to "user"),mapOf("varName" to "password")))
        val doc=FlowDocument(listOf(node("s","START"),node("split","SPLIT_TEXT",split),node("collect","COUNTER",mapOf("targetVar" to "list","op" to "+","value" to "{{user}}\n")),
            node("filter","FILTER_LIST",mapOf("source" to "{{list}}","targetVar" to "filtered","countVar" to "count","outputFormat" to "lines","excludeExact" to "a","mode" to "blacklist"))),
            listOf(edge("s","split"),edge("split","collect"),edge("collect","split"),edge("split","filter","HET_DONG")))
        val runner=ScriptRunner(Host(),doc)
        assertTrue(runner.runScript().success)
        assertEquals("b",runner.context.variables["filtered"]); assertEquals("1",runner.context.variables["count"])
    }
    @Test fun cancellationStopsWaitingCard() = runBlocking {
        val entered=CompletableDeferred<Unit>()
        val host=object: ScenarioHost {
            override suspend fun execute(node: FlowNode,config: Map<String,Any>,context: ExecutionContext): CardResult { entered.complete(Unit); delay(60000); error("Must be cancelled") }
            override suspend fun loadScenario(idOrName: String): FlowDocument = error("Unused")
            override suspend fun waitMs(ms: Long) {}
        }
        val runner=ScriptRunner(host,FlowDocument(listOf(node("s","START"),node("tap","TAP")),listOf(edge("s","tap"))))
        val job=launch { runner.runScript() }
        entered.await(); job.cancelAndJoin(); assertTrue(job.isCancelled)
    }
    @Test fun exampleRunsEndToEndAgainstHttpServer() = runBlocking {
        val server=MockWebServer(); server.start()
        try {
            server.enqueue(MockResponse().setBody("{\"rounds\":4}"))
            val host=object: ScenarioHost {
                override suspend fun execute(node: FlowNode,config: Map<String,Any>,context: ExecutionContext)=ScenarioHttp.execute(config,context)
                override suspend fun loadScenario(idOrName: String): FlowDocument = error("Không có external scenario")
                override suspend fun waitMs(ms: Long) {}
            }
            val runner=ScriptRunner(host,FlowParser.parseJson(File("../../../examples/scenario-e2e.json").readText()))
            runner.context.variables["server_ip"]=server.url("/").toString().trimEnd('/')
            runner.context.variables["device_id"]="TEST_DEVICE"
            val logs=mutableListOf<String>()
            assertTrue(runner.runScript(onLog={ logs.add(it) }).success)
            assertEquals("6",runner.context.variables["sum"])
            assertTrue(logs.any { it.startsWith("E2E_OK") })
        } finally { server.shutdown() }
    }
    @Test fun pixelAndSwipeVectors() {
        assertEquals(.95,ImageMatchers.threshold("95"),.0001)
        assertThrows(Exception::class.java) { ImageMatchers.threshold("101") }
        assertTrue(ImageMatchers.pixelMatches(0xff123456.toInt(),"#123456"))
        assertTrue(ImageMatchers.pixelMatches(0xff123456.toInt(),"123456"))
        assertFalse(ImageMatchers.pixelMatches(0xff123456.toInt(),"#ffffff"))
        FlowParser.objects(vectors.getJSONObject("swipeRandom").getJSONArray("cases")).forEach { row ->
            val screen=row.getJSONObject("screen")
            repeat(100) {
                val p=MotionGeometry.random(screen.getDouble("W").toFloat(),screen.getDouble("H").toFloat(),row.getString("direction"))
                val vertical=row.getString("axis")=="y"
                val start=if(vertical) p.startY else p.startX
                val end=if(vertical) p.endY else p.endX
                val cross=if(vertical) p.startX else p.startY
                assertTrue(start >= row.getJSONObject("start").getDouble("min")-.01 && start <= row.getJSONObject("start").getDouble("max")+.01)
                assertTrue(end >= row.getJSONObject("end").getDouble("min")-.01 && end <= row.getJSONObject("end").getDouble("max")+.01)
                assertTrue(cross >= row.getJSONObject("cross").getDouble("min")-.01 && cross <= row.getJSONObject("cross").getDouble("max")+.01)
            }
        }
    }
    @Test fun parseJsonVectors() = runBlocking {
        FlowParser.objects(vectors.getJSONArray("parseJson")).forEach { row ->
            val host=Host()
            val cfg=FlowParser.jsonMap(row.getJSONObject("config"))
            val doc=FlowDocument(listOf(node("s","START"),node("parse","PARSE_JSON",cfg),node("ok","LOG",mapOf("text" to "TRUE")),node("bad","LOG",mapOf("text" to "LOI_JSON"))),
                listOf(edge("s","parse"),edge("parse","ok"),edge("parse","bad","LOI_JSON")))
            val runner=ScriptRunner(host,doc,context=context(row.getJSONObject("vars")))
            val logs=mutableListOf<String>()
            val result=runner.runScript(onLog={ logs.add(it) })
            if(row.has("error")) assertFalse(result.success) else {
                assertTrue(result.success); assertTrue(logs.contains(row.getString("expectPort")))
                row.getJSONObject("expectVars").keys().forEach { key -> equivalent(row.getJSONObject("expectVars").get(key).toString(),runner.context.variables[key].toString()) }
            }
        }
    }
}
