package com.example.xem_video

import com.example.xem_video.engine.*
import kotlinx.coroutines.*
import org.junit.Assert.*
import org.junit.Test

class ScriptPauseGateTest {
    @Test fun splitCursorAndVariablesContinueWithoutRepeatingCompletedCard() = runBlocking {
        val gate = ScriptPauseGate()
        val first = CompletableDeferred<Unit>()
        val chunks = mutableListOf<String>()
        val host = object : ScenarioHost {
            override suspend fun execute(node: FlowNode, config: Map<String, Any>, context: ExecutionContext): CardResult {
                chunks.add(config["text"].toString())
                if (chunks.size == 1) { gate.request(); first.complete(Unit) }
                return CardResult()
            }
            override suspend fun loadScenario(idOrName: String): FlowDocument = error("unused")
            override suspend fun waitMs(ms: Long) { }
        }
        val document = FlowDocument(
            listOf(FlowNode("s", "START"),
                FlowNode("split", "SPLIT_TEXT", NodeData(config = mapOf("mode" to "characters", "source" to "123", "chunkSize" to "1", "targetVar" to "chunk"))),
                FlowNode("use", "TYPE_TEXT", NodeData(config = mapOf("text" to "{{chunk}}"))), FlowNode("end", "END")),
            listOf(FlowEdge(source="s",target="split"),FlowEdge(source="split",target="use"),FlowEdge(source="use",target="split"),FlowEdge(source="split",target="end",sourceHandle="HET_DONG")))
        val runner = ScriptRunner(host, document, pauseGate=gate)
        val work = async { runner.runScript() }
        withTimeout(2000) { first.await() }
        assertTrue(gate.ready(work))
        delay(50)
        assertEquals(listOf("1"), chunks)
        assertEquals("1", runner.context.variables["chunk"])
        gate.resume()
        assertTrue(withTimeout(2000) { work.await() }.success)
        assertEquals(listOf("1", "2", "3"), chunks)
    }

    @Test fun waitsKeepRemainingDurationAndStopCannotResumeCancelledRun() = runBlocking {
        val gate = ScriptPauseGate()
        var elapsed = 0L
        val first = CompletableDeferred<Unit>()
        val work = launch {
            gate.waitMs(500) { slice ->
                elapsed += slice
                if (elapsed == 100L) { gate.request(); first.complete(Unit) }
            }
        }
        first.await(); assertTrue(gate.ready(work))
        assertEquals(100L, elapsed)
        gate.resume(); work.join()
        assertEquals(500L, elapsed)
        gate.request()
        var action = false
        val cancelled = launch { gate.checkpoint(); action = true }
        assertTrue(gate.ready(cancelled))
        cancelled.cancelAndJoin(); gate.resume(); yield()
        assertFalse(action)
    }

    @Test fun activeCardMustFinishBeforeManualInputIsReady() = runBlocking {
        val gate = ScriptPauseGate()
        val started = CompletableDeferred<Unit>()
        val finish = CompletableDeferred<Unit>()
        val work = launch { started.complete(Unit); finish.await(); gate.checkpoint() }
        started.await(); gate.request()
        assertFalse(gate.ready(work))
        finish.complete(Unit)
        assertTrue(gate.ready(work))
        gate.resume(); work.join()
    }

    @Test fun pauseInsideChildKeepsCallStackAndReturnsToParentOnce() = runBlocking {
        val gate = ScriptPauseGate()
        val first = CompletableDeferred<Unit>()
        val seen = mutableListOf<String>()
        fun chain(vararg nodes: FlowNode) = FlowDocument(nodes.toList(), nodes.toList().zipWithNext().map { (a,b) -> FlowEdge(source=a.id,target=b.id) })
        val child = chain(FlowNode("cs","START"),
            FlowNode("one","TYPE_TEXT",NodeData(config=mapOf("text" to "child-first"))),
            FlowNode("two","TYPE_TEXT",NodeData(config=mapOf("text" to "child-second"))),FlowNode("ce","LOG",NodeData(config=mapOf("text" to "child done"))))
        val parent = chain(FlowNode("ps","START"),
            FlowNode("call","CALL_SCENARIO",NodeData(config=mapOf("targetType" to "scenario", "scenarioId" to "child", "inheritVariables" to true))),
            FlowNode("after","TYPE_TEXT",NodeData(config=mapOf("text" to "parent"))),FlowNode("pe","END"))
        val host = object : ScenarioHost {
            override suspend fun execute(node: FlowNode, config: Map<String, Any>, context: ExecutionContext): CardResult {
                seen.add(config["text"].toString())
                if (seen.size == 1) { gate.request(); first.complete(Unit) }
                return CardResult()
            }
            override suspend fun loadScenario(idOrName: String) = child
            override suspend fun waitMs(ms: Long) { }
        }
        val work = async { ScriptRunner(host,parent,pauseGate=gate).runScript() }
        withTimeout(2000) { first.await() }; assertTrue(gate.ready(work))
        assertEquals(listOf("child-first"), seen)
        gate.resume()
        assertTrue(withTimeout(2000) { work.await() }.success)
        assertEquals(listOf("child-first","child-second","parent"), seen)
    }
}
