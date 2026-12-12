package com.example.xem_video

import com.example.xem_video.engine.*
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

class RemainderTest {
    @Test fun dividesAtEveryMultipleAndRejectsZero() {
        assertEquals("0",ScenarioValues.counter("r","10","%","5"))
        assertEquals("1",ScenarioValues.counter("r","11","%","5"))
        assertEquals("0",ScenarioValues.counter("r","20","%","5"))
        assertThrows(ActionException::class.java) { ScenarioValues.counter("r","10","%","0") }
    }
    @Test fun copyRemainderAndIfPreserveOriginalCounter() = runBlocking {
        val host=object : ScenarioHost {
            override suspend fun execute(node: FlowNode,config: Map<String,Any>,context: ExecutionContext)=error("Not expected")
            override suspend fun loadScenario(idOrName: String): FlowDocument=error("Not used")
            override suspend fun waitMs(ms: Long) {}
        }
        fun node(id:String,type:String,c:Map<String,Any> = emptyMap())=FlowNode(id,type,NodeData(config=c))
        val nodes=listOf(node("s","START"),node("copy","COUNTER",mapOf("targetVar" to "remainder","op" to "=","value" to "{{job_number}}")),node("mod","COUNTER",mapOf("targetVar" to "remainder","op" to "%","value" to "{{views_before_rest}}")),node("if","IF_COMPARE",mapOf("conditions" to listOf(mapOf("left" to "{{remainder}}","op" to "==","right" to "0")))),node("end","END"))
        fun edge(a:String,b:String,p:String="TRUE")=FlowEdge(source=a,target=b,sourceHandle=p)
        val ctx=ExecutionContext(variables=mutableMapOf("job_number" to "10","views_before_rest" to "5"))
        val result=ScriptRunner(host,FlowDocument(nodes,listOf(edge("s","copy"),edge("copy","mod"),edge("mod","if"),edge("if","end"))),context=ctx).runScript()
        assertTrue(result.error,result.success)
        assertEquals("10",ctx.variables["job_number"])
        assertEquals("0",ctx.variables["remainder"])
    }
}
