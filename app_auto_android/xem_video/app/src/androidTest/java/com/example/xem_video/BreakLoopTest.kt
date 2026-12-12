package com.example.xem_video

import com.example.xem_video.engine.*
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

class BreakLoopTest {
    private class Host : ScenarioHost {
        val calls = mutableListOf<String>()
        override suspend fun execute(node: FlowNode, config: Map<String, Any>, context: ExecutionContext): CardResult { calls.add(node.id); return CardResult() }
        override suspend fun loadScenario(idOrName: String): FlowDocument = error("Not used")
        override suspend fun waitMs(ms: Long) {}
    }
    private fun node(id: String, type: String, cfg: Map<String, Any> = emptyMap()) = FlowNode(id, type, NodeData(config = cfg))
    private fun edge(from: String, to: String, port: String = "TRUE") = FlowEdge(source = from, target = to, sourceHandle = port)
    private val condition = mapOf<String, Any>("conditions" to listOf(mapOf("left" to "1", "op" to "==", "right" to "1")), "joinOp" to "AND")
    private fun loop(id: String, type: String) = node(id, type, if (type == "LOOP_FOR") mapOf("count" to "5", "indexVar" to "i", "startAt" to "0") else condition + mapOf("maxLoops" to "5"))

    @Test fun breakForAndWhileSkipRemainingBodyAndFollowDone() = runBlocking {
        for (type in listOf("LOOP_FOR", "LOOP_WHILE")) {
            val host = Host()
            val doc = FlowDocument(listOf(node("s", "START"), loop("loop", type), node("first", "KEY_HOME"), node("check", "IF_COMPARE", condition), node("break", "BREAK_LOOP"), node("skipped", "KEY_BACK"), node("after", "KEY_HOME"), node("end", "END")),
                listOf(edge("s", "loop"), edge("loop", "first", "LAP"), edge("first", "check"), edge("check", "break", "TRUE"), edge("check", "skipped", "FALSE"), edge("skipped", "loop"), edge("loop", "after", "XONG"), edge("after", "end")))
            val runner = ScriptRunner(host, doc)
            assertTrue(type, runner.runScript().success)
            assertEquals(type, listOf("first", "after"), host.calls)
        }
    }

    @Test fun nestedBreakOnlyExitsInnerLoopAndOuterCounterContinues() = runBlocking {
        val host = Host()
        val doc = FlowDocument(listOf(node("s", "START"), node("outer", "LOOP_FOR", mapOf("count" to "3", "indexVar" to "outer_i", "startAt" to "0")), loop("inner", "LOOP_WHILE"), node("break", "BREAK_LOOP"), node("afterInner", "KEY_HOME"), node("afterOuter", "KEY_BACK"), node("end", "END")),
            listOf(edge("s", "outer"), edge("outer", "inner", "LAP"), edge("inner", "break", "LAP"), edge("inner", "afterInner", "XONG"), edge("afterInner", "outer"), edge("outer", "afterOuter", "XONG"), edge("afterOuter", "end")))
        val runner = ScriptRunner(host, doc)
        assertTrue(runner.runScript().success)
        assertEquals(listOf("afterInner", "afterInner", "afterInner", "afterOuter"), host.calls)
        assertEquals("2", runner.context.variables["outer_i"])
    }

    @Test fun breakOutsideLoopFailsOrUsesErrorWire() = runBlocking {
        val nodes = listOf(node("s", "START"), node("break", "BREAK_LOOP"), node("recover", "KEY_HOME"), node("end", "END"))
        val host = Host()
        val failed = ScriptRunner(host, FlowDocument(nodes, listOf(edge("s", "break")))).runScript()
        assertFalse(failed.success)
        assertTrue(failed.error!!.contains("ngoài"))
        val recovered = ScriptRunner(host, FlowDocument(nodes, listOf(edge("s", "break"), edge("break", "recover", "ERROR"), edge("recover", "end")))).runScript()
        assertTrue(recovered.success)
        assertEquals(listOf("recover"), host.calls)
    }

    @Test fun breakWithMissingDoneWireFailsClearly() = runBlocking {
        val doc = FlowDocument(listOf(node("s", "START"), loop("loop", "LOOP_FOR"), node("break", "BREAK_LOOP")), listOf(edge("s", "loop"), edge("loop", "break", "LAP")))
        val result = ScriptRunner(Host(), doc).runScript()
        assertFalse(result.success)
        assertTrue(result.error!!.contains("XONG"))
    }

    @Test fun subroutineCannotBreakCallersLoop() = runBlocking {
        val host = Host()
        val doc = FlowDocument(listOf(node("s", "START"), loop("loop", "LOOP_FOR"), node("call", "CALL_SCENARIO", mapOf("targetType" to "subroutine", "subroutine" to "sub")), node("sub", "SUB_START", mapOf("name" to "sub")), node("break", "BREAK_LOOP"), node("end", "END")),
            listOf(edge("s", "loop"), edge("loop", "call", "LAP"), edge("call", "loop"), edge("loop", "end", "XONG"), edge("sub", "break")))
        assertFalse(ScriptRunner(host, doc).runScript().success)
    }
}
