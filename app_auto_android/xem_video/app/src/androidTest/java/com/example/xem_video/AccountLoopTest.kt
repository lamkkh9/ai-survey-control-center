package com.example.xem_video

import com.example.xem_video.engine.*
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

class AccountLoopTest {
    private val host = object : ScenarioHost {
        override suspend fun execute(node: FlowNode, config: Map<String, Any>, context: ExecutionContext): CardResult = error("No Android action expected")
        override suspend fun loadScenario(idOrName: String): FlowDocument = error("No child scenario expected")
        override suspend fun waitMs(ms: Long) {}
    }
    private fun document(backEdge: Boolean): FlowDocument {
        fun node(id: String, type: String, cfg: Map<String, Any> = emptyMap()) = FlowNode(id, type, NodeData(config = cfg))
        fun edge(from: String, to: String, port: String = "TRUE") = FlowEdge(source = from, target = to, sourceHandle = port)
        return FlowDocument(
            nodes = listOf(node("start", "START"), node("for", "LOOP_FOR", mapOf("count" to "3", "startAt" to "0", "indexVar" to "acc_so")),
                node("parse", "PARSE_JSON", mapOf("source" to "{{accounts}}", "extract" to listOf(mapOf("path" to "[{{acc_so}}].username", "targetVar" to "USERNAME")))),
                node("log", "LOG", mapOf("text" to "{{USERNAME}}")), node("end", "END")),
            edges = listOf(edge("start", "for"), edge("for", "parse", "LAP"), edge("parse", "log"), edge("for", "end", "XONG")) + if (backEdge) listOf(edge("log", "for")) else emptyList(),
            variables = listOf(FlowVariable("accounts", "Static", """[{"username":"first"},{"username":"second"},{"username":"third"},{"username":"fourth"}]"""))
        )
    }
    @Test fun threeIterationsExtractThreeAccountsAndReachEnd() = runBlocking {
        val logs = mutableListOf<String>()
        val runner = ScriptRunner(host, document(true))
        val result = runner.runScript(onLog = { logs.add(it) })
        assertTrue(result.error, result.success)
        assertEquals(listOf("first", "second", "third"), logs.filter { it in setOf("first", "second", "third", "fourth") })
        assertEquals("2", runner.context.variables["acc_so"])
        assertEquals("third", runner.context.variables["USERNAME"])
        assertEquals(12, result.steps)
    }
    @Test fun missingBackEdgeReportsFailureInsteadOfSuccessfulCompletion() = runBlocking {
        val result = ScriptRunner(host, document(false)).runScript()
        assertFalse(result.success)
        assertTrue(result.error!!.contains("thiếu dây TRUE"))
        assertTrue(result.error!!.contains("FOR/WHILE"))
    }
}
