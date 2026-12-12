package com.example.xem_video.engine

import android.accessibilityservice.AccessibilityService
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.delay
import org.json.JSONArray
import org.json.JSONObject

data class FlowVariable(val name: String, val type: String, val value: String)
data class FlowDocument(val nodes: List<FlowNode> = emptyList(), val edges: List<FlowEdge> = emptyList(),
    val variables: List<FlowVariable> = emptyList(), val schemaVersion: Int = 2, val id: String = "", val name: String = "")
data class FlowNode(val id: String, val type: String, val data: NodeData = NodeData())
data class NodeData(val waitBefore: Long = 0, val waitAfter: Long = 0, val config: Map<String, Any> = emptyMap(), val title: String = "")
data class FlowEdge(val id: String? = null, val source: String, val target: String, val sourceHandle: String? = "TRUE")
data class CardResult(val port: String = "TRUE", val error: String? = null)
data class ScriptResult(val success: Boolean, val steps: Int, val error: String? = null)

interface ScenarioHost {
    suspend fun execute(node: FlowNode, config: Map<String, Any>, context: ExecutionContext): CardResult
    suspend fun loadScenario(idOrName: String): FlowDocument
    suspend fun waitMs(ms: Long) { delay(ms) }
}
class ScriptRunner(private val host: ScenarioHost, val document: FlowDocument, val stackDepth: Int = 0,
    val context: ExecutionContext = ExecutionContext(), private val budget: StepBudget = StepBudget(), private val pauseGate: ScriptPauseGate = ScriptPauseGate()) {
    constructor(service: AccessibilityService, document: FlowDocument, pauseGate: ScriptPauseGate = ScriptPauseGate()) : this(AndroidScenarioHost(service),document, pauseGate = pauseGate)
    class StepBudget(var remaining: Int = 100000, var ended: Boolean = false)
    @Volatile var isRunning = true
    fun stop() { isRunning = false }
    private val byId = document.nodes.associateBy { it.id }
    private val outgoing = document.edges.groupBy { it.source }
    private val loopBodies = mutableMapOf<String,Set<String>>()
    private val loopRegions = mutableMapOf<String,Set<String>>()
    init { ScenarioContract.validate(document); ScenarioValues.initialize(document,context); analyzeLoops() }
    private fun analyzeLoops() {
        document.nodes.filter { it.type in setOf("LOOP_FOR","LOOP_WHILE") }.forEach { loop ->
            // Include terminal break branches, even when they never return to the header.
            val exits = outgoing[loop.id].orEmpty().filter { (it.sourceHandle ?: "TRUE") != "LAP" }.map { it.target }.toSet()
            val region = mutableSetOf<String>()
            val pending = java.util.ArrayDeque(outgoing[loop.id].orEmpty().filter { it.sourceHandle == "LAP" }.map { it.target })
            while (pending.isNotEmpty()) {
                val id = pending.removeFirst()
                if (id == loop.id || id in exits || !region.add(id)) continue
                if (byId[id]?.type !in setOf("BREAK_LOOP", "RETURN", "END")) pending.addAll(outgoing[id].orEmpty().map { it.target })
            }
            loopRegions[loop.id] = region
            fun reachable(start: List<String>, reverse: Boolean): Set<String> {
                val found = mutableSetOf<String>(); val q = java.util.ArrayDeque(start)
                while(q.isNotEmpty()) {
                    val id = q.removeFirst()
                    if(id == loop.id || !found.add(id)) continue
                    val next = if(reverse) document.edges.filter { it.target == id && it.sourceHandle != "LAP" }.map { it.source } else outgoing[id].orEmpty().map { it.target }
                    q.addAll(next)
                }
                return found
            }
            loopBodies[loop.id] = reachable(outgoing[loop.id].orEmpty().filter { it.sourceHandle == "LAP" }.map { it.target },false) intersect
                reachable(document.edges.filter { it.target == loop.id && it.sourceHandle != "LAP" }.map { it.source },true)
        }
    }
    suspend fun runScript(onLog: (String)->Unit = {}, onStep: (FlowNode,Int,Int)->Unit = { _,_,_ -> }): ScriptResult =
        runFrom(document.nodes.single { it.type == "START" },context,0,false,onLog,onStep)
    private suspend fun runFrom(start: FlowNode, ctx: ExecutionContext, depth: Int, subroutine: Boolean,
        rawLog: (String)->Unit, step: (FlowNode,Int,Int)->Unit): ScriptResult {
        val log: (String) -> Unit = { rawLog(ScenarioLogRedactor.mask(it, ctx.variables)) }
        if(depth + stackDepth >= 50) return ScriptResult(false,0,"Vượt quá 50 cấp gọi")
        var current: FlowNode? = start; var previous: FlowNode? = null; var steps = 0
        val loops = mutableMapOf<String,Int>(); val cursors = mutableMapOf<String,Int>()
        val characterSplitters = mutableMapOf<String,CharacterSplitter>()
        val activeLoops = mutableListOf<String>()
        while(isRunning && current != null) {
            pauseGate.checkpoint()
            if(budget.ended) return ScriptResult(true,steps)
            currentCoroutineContext().ensureActive()
            if(--budget.remaining < 0) return ScriptResult(false,steps,"Vượt giới hạn 100000 bước")
            val node = current; steps++; step(node,steps,document.nodes.size)
            val activityName = node.data.title.replace(Regex("[\\r\\n\\t]+"), " ").trim()
            log("Bước " + steps + " [" + node.id + "] " + node.type + if(activityName.isNotEmpty()) " — " + activityName else "")
            var breakEdge: FlowEdge? = null
            val result = try {
                wait(node.data.config["waitBefore"],node.data.waitBefore,ctx)
                pauseGate.checkpoint()
                val cfg = ScenarioValues.resolveConfig(node.data.config,ctx,node.type)
                val r = when(node.type) {
                    "START","SUB_START" -> CardResult()
                    "END" -> { budget.ended=true; return ScriptResult(true,steps) }
                    "RETURN" -> return if(subroutine) ScriptResult(true,steps) else ScriptResult(false,steps,"RETURN nằm ngoài hàm con")
                    "BREAK_LOOP" -> {
                        val loopId = activeLoops.lastOrNull() ?: throw ActionException("Thoát vòng lặp nằm ngoài FOR/WHILE đang chạy")
                        breakEdge = outgoing[loopId].orEmpty().singleOrNull { it.sourceHandle == "XONG" }
                            ?: throw ActionException("Vòng lặp $loopId thiếu dây XONG để thoát")
                        activeLoops.removeAt(activeLoops.lastIndex)
                        loops.remove(loopId)
                        log("Thoát vòng lặp [$loopId] → XONG")
                        CardResult()
                    }
                    "COUNTER" -> {
                        val name = ScenarioValues.target(cfg["targetVar"])
                        ctx.variables[name] = ScenarioValues.counter(name,ctx.variables[name]?.toString(),cfg["op"]?.toString() ?: "=",cfg["value"]?.toString() ?: "")
                        CardResult()
                    }
                    "IF_COMPARE" -> CardResult(if(ScenarioValues.conditions(cfg,ctx)) "TRUE" else "FALSE")
                    "LOOP_FOR","LOOP_WHILE" -> {
                        if(previous?.id !in loopBodies[node.id].orEmpty()) loops[node.id] = 0
                        val count = loops[node.id] ?: 0
                        val limit = ScenarioValues.integer(cfg[if(node.type == "LOOP_FOR") "count" else "maxLoops"],"Số vòng",0,100000).toInt()
                        val go = count < limit && (node.type == "LOOP_FOR" || ScenarioValues.conditions(cfg,ctx))
                        if(go) {
                            if (node.id !in activeLoops) activeLoops.add(node.id)
                            loops[node.id] = count + 1
                            cfg["indexVar"]?.toString()?.takeIf { it.isNotBlank() }?.let { ctx.variables[ScenarioValues.target(it)] = (count + ScenarioValues.integer(cfg["startAt"] ?: "1","startAt",0,1)).toString() }
                            CardResult("LAP")
                        } else { loops.remove(node.id); activeLoops.remove(node.id); CardResult("XONG") }
                    }
                    "SPLIT_TEXT" -> {
                        val mode = cfg["mode"]?.toString() ?: "lines"
                        require(mode in setOf("lines", "characters")) { "Chế độ tách không hợp lệ" }
                        if (mode == "characters") {
                            val source = cfg["source"]?.toString() ?: throw ActionException("Thiếu source")
                            val size = ScenarioValues.integer(cfg["chunkSize"]?.toString()?.trim(), "Số ký tự mỗi lần", 1, 100000).toInt()
                            val target = ScenarioValues.target(cfg["targetVar"])
                            val countTarget = cfg["countVar"]?.toString()?.takeIf { it.isNotBlank() }?.let(ScenarioValues::target)
                            require(target != countTarget) { "Biến nhóm ký tự và biến số nhóm phải khác nhau" }
                            val splitter = characterSplitters[node.id]?.takeIf { it.source == source && it.size == size }
                                ?: CharacterSplitter(source, size).also { characterSplitters[node.id] = it }
                            val chunk = splitter.next()
                            ctx.variables[target] = chunk ?: ""
                            if (countTarget != null) ctx.variables[countTarget] = splitter.count.toString()
                            CardResult(if (chunk == null) "HET_DONG" else "TRUE")
                        } else {
                            val lines = (cfg["source"]?.toString() ?: throw ActionException("Thiếu source")).split(Regex("\\r?\\n")).filter { it.isNotBlank() }
                            val cursor = cursors[node.id] ?: 0
                            if(cursor >= lines.size) CardResult("HET_DONG") else {
                                val delimiter = cfg["delimiter"]?.toString() ?: "|"
                                require(delimiter.isNotEmpty()) { "Dấu phân cách rỗng" }
                                val values = lines[cursor].split(delimiter).map { it.trim() }
                                (cfg["fields"] as? List<*> ?: emptyList<Any>()).forEachIndexed { i,field ->
                                    ctx.variables[ScenarioValues.target((field as? Map<*,*>)?.get("varName"))] = values.getOrElse(i) { "" }
                                }
                                cursors[node.id] = cursor + 1; CardResult()
                            }
                        }
                    }
                    "PARSE_JSON" -> {
                        val source = cfg["source"]?.toString() ?: throw ActionException("Thiếu source")
                        val parsed = try { ScenarioValues.json(source) } catch (_: Exception) { null }
                        if(parsed == null) CardResult("LOI_JSON","JSON không hợp lệ") else { ScenarioValues.extract(parsed,cfg["extract"],ctx,cfg["missingPath"] == "error"); CardResult() }
                    }
                    "FILTER_LIST" -> { ScenarioValues.filter(cfg,ctx); CardResult() }
                    "CALL_SCENARIO" -> {
                        val childCtx = if(cfg["inheritVariables"] != false) ctx else ExecutionContext()
                        val targetDoc = if(cfg["targetType"] == "subroutine") document else host.loadScenario(cfg["scenarioId"]?.toString() ?: throw ActionException("Thiếu scenarioId"))
                        ScenarioValues.initialize(targetDoc,childCtx)
                        val params = cfg["passParams"]?.toString().orEmpty()
                        if(params.isNotBlank()) {
                            val obj = ScenarioValues.json(params) as? JSONObject ?: throw ActionException("passParams phải là object")
                            FlowParser.jsonMap(obj).forEach { (k,v) -> childCtx.variables[ScenarioValues.target(k)] = ScenarioValues.stringify(v); childCtx.declaredVariables.add(k) }
                        }
                        val child = if(cfg["targetType"] == "subroutine") {
                            val sub = document.nodes.singleOrNull { it.type == "SUB_START" && it.data.config["name"] == cfg["subroutine"] } ?: throw ActionException("Không tìm thấy hàm con")
                            runFrom(sub,childCtx,depth+1,true,log,step)
                        } else ScriptRunner(host,targetDoc,stackDepth+depth+1,childCtx,budget,pauseGate).runScript(log,step)
                        if(!child.success) throw ActionException(child.error ?: "Kịch bản con thất bại")
                        CardResult()
                    }
                    "LOG" -> { log(cfg["text"]?.toString() ?: ""); CardResult() }
                    else -> host.execute(node,cfg,ctx)
                }
                if(r.port !in ScenarioContract.errorPorts) wait(node.data.config["waitAfter"],node.data.waitAfter,ctx)
                r
            } catch(e: CancellationException) { throw e } catch(e: Exception) { CardResult("ERROR",e.message ?: "Lỗi card") }
            result.error?.let { log(result.port + " [" + node.id + "]: " + it) }
            val edge = if (result.port == "TRUE" && breakEdge != null) breakEdge else outgoing[node.id].orEmpty().singleOrNull { (it.sourceHandle ?: "TRUE") == result.port }
            if(edge == null) {
                if (result.port !in ScenarioContract.errorPorts && activeLoops.isNotEmpty()) {
                    return ScriptResult(false, steps, "Card ${node.id} thiếu dây ${result.port} trong vòng ${activeLoops.last()}; nối card cuối quay lại FOR/WHILE hoặc dùng Thoát vòng lặp")
                }
                return ScriptResult(result.port !in ScenarioContract.errorPorts,steps,if(result.port in ScenarioContract.errorPorts) result.error ?: "Cổng lỗi chưa nối" else null)
            }
            // Region includes break-only branches; do not reset an outer loop when
            // entering an inner break that has no back-edge to the outer header.
            activeLoops.removeAll { id ->
                val exited = edge.target != id && edge.target !in loopRegions[id].orEmpty()
                if (exited) loops.remove(id)
                exited
            }
            previous = node; current = byId.getValue(edge.target)
        }
        return ScriptResult(false,steps,"Kịch bản đã dừng")
    }
    private suspend fun wait(raw: Any?, fallback: Long, ctx: ExecutionContext) {
        val cfg = raw as? Map<*,*>
        val min = ScenarioValues.integer(ScenarioValues.resolve((cfg?.get("min") ?: raw ?: fallback).toString(),ctx),"Thời gian chờ",0,86400000)
        val max = if(cfg?.get("random") == true) ScenarioValues.integer(ScenarioValues.resolve(cfg["max"].toString(),ctx),"Chờ tối đa",min,86400000) else min
        pauseGate.waitMs(if(min == max) min else kotlin.random.Random.nextLong(min,max+1)) { host.waitMs(it) }
    }
    companion object { fun parseJson(jsonString: String) = FlowParser.parseJson(jsonString) }
}
