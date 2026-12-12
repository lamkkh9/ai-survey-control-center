package com.example.xem_video

import com.example.xem_video.engine.*
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.io.File

class CharacterSplitTest {
    @Test fun sharedWebVectorsMatchAndroid() {
        val vectors = JSONObject(File("../../../src/scenario-test-vectors.json").readText()).getJSONArray("splitCharacters")
        FlowParser.objects(vectors).forEach { row ->
            fun split(): List<String> {
                val size = ScenarioValues.integer(row.getString("chunkSize").trim(), "Số ký tự", 1, 100000).toInt()
                val splitter = CharacterSplitter(row.getString("source"), size)
                return generateSequence { splitter.next() }.toList().also { assertEquals(it.size, splitter.count) }
            }
            if (row.has("error")) assertThrows(Exception::class.java) { split() }
            else assertEquals((0 until row.getJSONArray("expect").length()).map { row.getJSONArray("expect").getString(it) }, split())
        }
    }

    private class Host(val afterChunk: (ExecutionContext, Int) -> Unit = { _, _ -> }) : ScenarioHost {
        val chunks = mutableListOf<String>()
        override suspend fun execute(node: FlowNode, config: Map<String, Any>, context: ExecutionContext): CardResult {
            chunks.add(config["text"].toString())
            afterChunk(context, chunks.size)
            return CardResult()
        }
        override suspend fun loadScenario(idOrName: String): FlowDocument = error("No child scenarios")
        override suspend fun waitMs(ms: Long) {}
    }
    private fun document(config: Map<String, Any>) = FlowDocument(
        listOf(FlowNode("s", "START"), FlowNode("split", "SPLIT_TEXT", NodeData(config = config)),
            FlowNode("use", "TYPE_TEXT", NodeData(config = mapOf("text" to "{{chunk}}"))), FlowNode("end", "END")),
        listOf(FlowEdge(source = "s", target = "split"), FlowEdge(source = "split", target = "use"),
            FlowEdge(source = "use", target = "split"), FlowEdge(source = "split", target = "end", sourceHandle = "HET_DONG")))

    @Test fun runnerConsumesOneChunkPerVisitAndClearsOutputAtEnd() = runBlocking {
        for ((size, expected) in listOf("1" to listOf("A", "B", "C", "D", "E"), "2" to listOf("AB", "CD", "E"), "3" to listOf("ABC", "DE"), "4" to listOf("ABCD", "E"))) {
            val host = Host()
            val ctx = ExecutionContext(variables = mutableMapOf("source" to "ABCDE", "size" to size))
            val runner = ScriptRunner(host, document(mapOf("mode" to "characters", "source" to "{{source}}", "chunkSize" to "{{size}}", "targetVar" to "chunk", "countVar" to "total")), context = ctx)
            assertTrue(runner.runScript().success)
            assertEquals(expected, host.chunks)
            assertEquals("", ctx.variables["chunk"])
            assertEquals(expected.size.toString(), ctx.variables["total"])
        }
    }

    @Test fun changingSourceAndSizeRestartsCursor() = runBlocking {
        val host = Host { ctx, count -> if (count == 1) { ctx.variables["source"] = "XYZ"; ctx.variables["size"] = "1" } }
        val ctx = ExecutionContext(variables = mutableMapOf("source" to "ABCDE", "size" to "2"))
        assertTrue(ScriptRunner(host, document(mapOf("mode" to "characters", "source" to "{{source}}", "chunkSize" to "{{size}}", "targetVar" to "chunk")), context = ctx).runScript().success)
        assertEquals(listOf("AB", "X", "Y", "Z"), host.chunks)
    }

    @Test fun emptySourceImmediatelyExitsAndClearsStaleValue() = runBlocking {
        val ctx = ExecutionContext(variables = mutableMapOf("chunk" to "stale"))
        val host = Host()
        assertTrue(ScriptRunner(host, document(mapOf("mode" to "characters", "source" to "", "chunkSize" to "2", "targetVar" to "chunk", "countVar" to "total")), context = ctx).runScript().success)
        assertTrue(host.chunks.isEmpty())
        assertEquals("", ctx.variables["chunk"])
        assertEquals("0", ctx.variables["total"])
    }

    @Test fun invalidConfigurationFailsWithoutTypingStaleData() = runBlocking {
        for (extra in listOf(mapOf("chunkSize" to "0"), mapOf("chunkSize" to "1.5"), mapOf("targetVar" to ""), mapOf("countVar" to "chunk"), mapOf("mode" to "unknown"))) {
            val host = Host()
            val cfg = mapOf("mode" to "characters", "source" to "ABC", "chunkSize" to "2", "targetVar" to "chunk") + extra
            assertFalse(ScriptRunner(host, document(cfg)).runScript().success)
            assertTrue(host.chunks.isEmpty())
        }
    }

    @Test fun legacyLineSplitIgnoresHiddenCharacterFields() = runBlocking {
        val host = Host()
        val ctx = ExecutionContext(declaredVariables = mutableSetOf("unset"))
        val cfg = mapOf("source" to "A|B\nC|D", "delimiter" to "|", "fields" to listOf(mapOf("varName" to "chunk")), "chunkSize" to "{{unset}}")
        assertTrue(ScriptRunner(host, document(cfg), context = ctx).runScript().success)
        assertEquals(listOf("A", "C"), host.chunks)
    }
}
