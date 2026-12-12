package com.example.xem_video.engine

import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener
import java.math.BigDecimal
import java.math.RoundingMode

object ScenarioContract {
    val types = setOf("TAP","SWIPE","TYPE_TEXT","ELEMENT_EXISTS","GET_ELEMENT_TEXT","SCROLL_UNTIL",
        "AI_OCR","TEMPLATE_MATCH","CHECK_PIXEL","KEY_BACK","KEY_HOME","KEY_APP_SWITCH","LAUNCH_APP",
        "GET_FOREGROUND_PACKAGE","CLEAR_APP_DATA","CLEAR_APP_CACHE","KILL_ALL_APPS","KILL_APP","ADB_COMMAND",
        "OVERLAY","LOG","COUNTER","IF_COMPARE","LOOP_FOR","LOOP_WHILE","SPLIT_TEXT","FILTER_LIST",
        "CALL_SCENARIO","SUB_START","RETURN","BREAK_LOOP","END","SET_PROXY","CLEAR_PROXY","HTTP_REQUEST","PARSE_JSON")
    val errorPorts = setOf("ERROR","THAT_BAI","LOI_JSON")
    fun ports(t: String): Set<String> = when(t) {
        "START","SUB_START" -> setOf("TRUE")
        "END","RETURN" -> emptySet()
        "BREAK_LOOP" -> setOf("ERROR")
        "ELEMENT_EXISTS","IF_COMPARE" -> setOf("TRUE","FALSE","ERROR")
        "LOOP_FOR","LOOP_WHILE" -> setOf("LAP","XONG","ERROR")
        "SPLIT_TEXT" -> setOf("TRUE","HET_DONG","ERROR")
        "SCROLL_UNTIL" -> setOf("THAY","KHONG_THAY","ERROR")
        "HTTP_REQUEST","SET_PROXY" -> setOf("THANH_CONG","THAT_BAI","ERROR")
        "PARSE_JSON" -> setOf("TRUE","LOI_JSON","ERROR")
        else -> setOf("TRUE","ERROR")
    }
    val variableName = Regex("^(?=[A-Za-z0-9_]*[A-Za-z_])[A-Za-z0-9_]+$")
    val reference = Regex("\\{\\{((?=[A-Za-z0-9_]*[A-Za-z_])[A-Za-z0-9_]+)\\}\\}")
    val numeric = Regex("^-?\\d+(\\.\\d+)?$")
    fun validate(d: FlowDocument) {
        require(d.schemaVersion == 2) { "Chỉ hỗ trợ schemaVersion 2; nâng cấp kịch bản trên web" }
        require(d.nodes.size in 1..10000 && d.edges.size <= 50000) { "Graph quá lớn hoặc rỗng" }
        require(d.nodes.count { it.type == "START" } == 1) { "Cần đúng một START" }
        require(d.nodes.map { it.id }.toSet().size == d.nodes.size) { "Node ID trùng" }
        require(d.nodes.all { it.id.isNotBlank() && (it.type == "START" || it.type in types) }) { "Node thiếu ID hoặc type không hỗ trợ" }
        val ids=d.nodes.associateBy { it.id }
        require(d.edges.all { it.source in ids && it.target in ids &&
            (it.sourceHandle ?: "TRUE") in ports(ids.getValue(it.source).type) &&
            ids.getValue(it.target).type !in setOf("START","SUB_START") }) { "Dây/cổng không hợp lệ" }
        require(d.edges.map { it.source to (it.sourceHandle ?: "TRUE") }.toSet().size == d.edges.size) { "Mỗi cổng chỉ có một dây" }
        require(d.variables.all { variableName.matches(it.name) && it.type in setOf("Static","Dynamic Account","Runtime") }) { "Biến không hợp lệ" }
        require(d.variables.map { it.name }.toSet().size == d.variables.size) { "Tên biến trùng" }
        val subs=d.nodes.filter { it.type == "SUB_START" }.map { it.data.config["name"]?.toString().orEmpty() }
        require(subs.all { it.isNotBlank() } && subs.toSet().size == subs.size) { "Tên hàm con thiếu hoặc trùng" }
    }
}
object FlowParser {
    fun parseJson(text: String): FlowDocument {
        StrictJson.validate(text)
        var value=JSONTokener(text).nextValue()
        if(value is String) { StrictJson.validate(value); value=JSONTokener(value).nextValue() }
        val root=value as? JSONObject ?: throw ActionException("Kịch bản phải là JSON object")
        val doc=if(root.has("nodes")) root else root.optJSONObject("document") ?: throw ActionException("Thiếu nodes")
        val nodes=objects(doc.getJSONArray("nodes")).map {
            val t=it.getString("type")
            FlowNode(it.getString("id"),t,NodeData(config=if(t=="START") emptyMap() else jsonMap(it.getJSONObject("config")), title=it.optString("title", "")))
        }
        val edges=objects(doc.getJSONArray("edges")).map { FlowEdge(it.optString("id"),it.getString("from"),it.getString("to"),it.optString("fromPort","TRUE")) }
        val vars=objects(doc.optJSONArray("variables") ?: JSONArray()).map { FlowVariable(it.getString("name"),it.optString("type","Static"),it.optString("value","")) }
        return FlowDocument(nodes,edges,vars,doc.optInt("schemaVersion",1),doc.optString("id",""),doc.optString("name","")).also(ScenarioContract::validate)
    }
    fun objects(a: JSONArray)=(0 until a.length()).map { a.getJSONObject(it) }
    fun jsonMap(o: JSONObject): Map<String,Any> = o.keys().asSequence().filter { !o.isNull(it) }.associateWith { convert(o.get(it)) }
    private fun convert(v: Any): Any = when(v) {
        is JSONObject -> jsonMap(v)
        is JSONArray -> (0 until v.length()).map { if(v.isNull(it)) "" else convert(v.get(it)) }
        else -> v
    }
}
object StrictJson {
    fun validate(text: String) {
        require(text.length <= 4*1024*1024) { "JSON quá lớn" }
        var pos=0
        fun space() { while(pos<text.length && text[pos] in " \r\n\t") pos++ }
        fun need(c: Char) { space(); require(pos<text.length && text[pos++]==c) { "JSON không hợp lệ" } }
        fun string() {
            need('"')
            while(pos<text.length) {
                val c=text[pos++]
                if(c=='"') return
                require(c.code>=32) { "Ký tự JSON không hợp lệ" }
                if(c=='\\') {
                    require(pos<text.length) { "Escape JSON thiếu" }
                    val e=text[pos++]
                    require(e in "\"\\/bfnrtu") { "Escape JSON không hợp lệ" }
                    if(e=='u') repeat(4) { require(pos<text.length && text[pos++].digitToIntOrNull(16)!=null) { "Unicode JSON sai" } }
                }
            }
            error("Chuỗi JSON chưa đóng")
        }
        fun value(depth: Int) {
            require(depth<=64) { "JSON lồng quá sâu" }; space(); require(pos<text.length)
            when(text[pos]) {
                '"' -> string()
                '{','[' -> {
                    val objectMode=text[pos++]=='{'; val end=if(objectMode) '}' else ']'
                    space()
                    if(pos<text.length && text[pos]==end) { pos++; return }
                    while(true) {
                        if(objectMode) { string(); need(':') }
                        value(depth+1); space(); require(pos<text.length)
                        if(text[pos]==end) { pos++; break }
                        need(',')
                    }
                }
                't','f','n' -> {
                    val token=when(text[pos]) { 't' -> "true"; 'f' -> "false"; else -> "null" }
                    require(text.startsWith(token,pos)); pos+=token.length
                }
                else -> {
                    val m=Regex("-?(?:0|[1-9]\\d*)(?:\\.\\d+)?(?:[eE][+-]?\\d+)?").find(text,pos)
                    require(m!=null && m.range.first==pos) { "Số JSON sai" }; pos=m.range.last+1
                }
            }
        }
        value(0); space(); require(pos==text.length) { "JSON chứa dữ liệu thừa" }
    }
}
object ScenarioValues {
    fun resolve(text: String,ctx: ExecutionContext): String = ScenarioContract.reference.replace(text) {
        val name=it.groupValues[1]
        when {
            ctx.variables.containsKey(name) -> ctx.variables.getValue(name).toString()
            name in ctx.declaredVariables -> throw ActionException("biến {{$name}} chưa có giá trị")
            else -> it.value
        }
    }
    fun resolveConfig(cfg: Map<String,Any>,ctx: ExecutionContext,type: String?=null): Map<String,Any> {
        val inactive=when(type) {
            "TAP" -> setOfNotNull(if(cfg["target"]!="element") "locator" else null,
                if(cfg["target"]!="coordPoint") "point" else null, if(cfg["target"]!="coordArea") "area" else null,
                if(cfg["tapKind"]!="hold") "holdMs" else null)
            "SWIPE" -> if(cfg["mode"]=="custom") setOf("direction") else setOf("from","to")
            "TYPE_TEXT" -> if(cfg["doType"]==false) setOf("text","inputMode","typeTime") else emptySet()
            "CALL_SCENARIO" -> if(cfg["targetType"]=="subroutine") setOf("scenarioId") else setOf("subroutine")
            "LAUNCH_APP" -> if(cfg["launchMode"]=="deeplink") setOf("activity") else setOf("deeplink")
            "HTTP_REQUEST" -> if(cfg["method"] in setOf("POST","PUT")) emptySet() else setOf("body")
            "SPLIT_TEXT" -> if(cfg["mode"] == "characters") setOf("delimiter", "fields") else setOf("chunkSize", "targetVar", "countVar")
            else -> emptySet()
        }
        fun walk(v: Any): Any = when(v) {
            is String -> resolve(v,ctx)
            is Map<*,*> -> v.entries.associate { it.key.toString() to walk(it.value ?: "") }
            is List<*> -> v.map { walk(it ?: "") }
            else -> v
        }
        return cfg.filterKeys { it !in inactive }.mapValues { (k,v) -> if(k in setOf("extract","sampleJson","waitBefore","waitAfter")) v else walk(v) }
    }
    fun integer(v: Any?,label: String,min: Long=0,max: Long=Int.MAX_VALUE.toLong()): Long {
        val n=v?.toString()?.toBigDecimalOrNull()?.let { try { it.longValueExact() } catch(_: ArithmeticException) { null } }
        return n?.takeIf { it in min..max } ?: throw ActionException(label+" phải là số nguyên trong ["+min+","+max+"]")
    }
    fun target(v: Any?)=v?.toString()?.trim()?.takeIf { ScenarioContract.variableName.matches(it) } ?: throw ActionException("Tên biến đích không hợp lệ")
    fun compare(l: String,op: String,r: String): Boolean {
        if(op=="contains") return l.contains(r)
        if(op=="startsWith") return l.startsWith(r)
        if(op=="endsWith") return l.endsWith(r)
        val cmp=if(ScenarioContract.numeric.matches(l) && ScenarioContract.numeric.matches(r)) l.toBigDecimal().compareTo(r.toBigDecimal()) else l.compareTo(r)
        return when(op) { "==" -> cmp==0; "!=" -> cmp!=0; ">" -> cmp>0; "<" -> cmp<0; ">=" -> cmp>=0; "<=" -> cmp<=0; else -> throw ActionException("Phép so sánh không hợp lệ: "+op) }
    }
    fun conditions(cfg: Map<String,Any>,ctx: ExecutionContext): Boolean {
        val rows=cfg["conditions"] as? List<*> ?: throw ActionException("Thiếu conditions")
        val results=rows.map {
            val c=it as? Map<*,*> ?: throw ActionException("Điều kiện không hợp lệ")
            compare(resolve(c["left"]?.toString().orEmpty(),ctx),c["op"]?.toString() ?: "==",resolve(c["right"]?.toString().orEmpty(),ctx))
        }
        return if(cfg["joinOp"]=="OR") results.any { it } else results.all { it }
    }
    fun counter(name: String,current: String?,op: String,value: String): String {
        fun number(s: String)=s.takeIf { ScenarioContract.numeric.matches(it) }?.toBigDecimal() ?: throw ActionException("Giá trị không phải số: "+s)
        fun fmt(n: BigDecimal)=n.setScale(10,RoundingMode.HALF_UP).stripTrailingZeros().toPlainString()
        if(op=="=") return value
        if(op=="+") {
            if(current.isNullOrEmpty()) return if(ScenarioContract.numeric.matches(value)) fmt(number(value)) else value
            return if(ScenarioContract.numeric.matches(current) && ScenarioContract.numeric.matches(value)) fmt(number(current).add(number(value))) else current+value
        }
        val a=number(current?.ifEmpty { "0" } ?: "0"); val b=number(value)
        return fmt(when(op) { "-" -> a.subtract(b); "*" -> a.multiply(b); "%" -> {
            if(b.compareTo(BigDecimal.ZERO)==0) throw ActionException("chia dư cho 0 (biến {{"+name+"}})")
            a.remainder(b)
        }; "/" -> {
            if(b.compareTo(BigDecimal.ZERO)==0) throw ActionException("chia cho 0 (biến {{"+name+"}})")
            a.divide(b,12,RoundingMode.HALF_UP)
        }; else -> throw ActionException("Phép tính không hợp lệ: "+op) })
    }
    fun json(text: String): Any { StrictJson.validate(text); return JSONArray("["+text+"]").get(0) }
    fun stringify(v: Any?): String=if(v==null || v==JSONObject.NULL) "" else v.toString()
    val pathSyntax=Regex("""^(?:[^.\[\]\s]+|\[\d+\])(?:\.[^.\[\]\s]+|\[\d+\])*$""")
    fun path(root: Any,path: String): Any? {
        if(!pathSyntax.matches(path)) throw ActionException("Đường dẫn JSON không hợp lệ: "+path)
        var cur: Any?=root
        Regex("""\[(\d+)\]|([^.\[\]]+)""").findAll(path).forEach {
            cur=if(it.groupValues[1].isNotEmpty()) (cur as? JSONArray)?.opt(it.groupValues[1].toInt()) else (cur as? JSONObject)?.opt(it.groupValues[2])
        }
        return cur
    }
    fun extract(root: Any?,rows: Any?,ctx: ExecutionContext, strict: Boolean = false) {
        val working = ExecutionContext(variables = ctx.variables.toMutableMap(), declaredVariables = ctx.declaredVariables.toMutableSet())
        var blocked=false
        (rows as? List<*> ?: emptyList<Any>()).forEach {
            val row=it as? Map<*,*> ?: throw ActionException("Dòng lấy dữ liệu không hợp lệ")
            if(row["targetVar"]?.toString().isNullOrBlank()) return@forEach
            val name=target(row["targetVar"]); working.declaredVariables.add(name)
            val resolvedPath = if (blocked || root == null) "" else resolve(row["path"]?.toString().orEmpty(),working).trim()
            val value = if (blocked || root == null) null else path(root, resolvedPath)
            if (strict && !blocked && (root == null || value == null)) throw ActionException("Không tìm thấy đường dẫn JSON: $resolvedPath; kiểm tra chỉ số mảng từ 0 và tên trường")
            working.variables[name]=stringify(value)
            @Suppress("UNCHECKED_CAST") val condition=row["condition"] as? Map<String,Any>
            if(!blocked && condition!=null && !conditions(condition,working)) blocked=true
        }
        ctx.variables.putAll(working.variables)
        ctx.declaredVariables.addAll(working.declaredVariables)
    }
    fun initialize(doc: FlowDocument,ctx: ExecutionContext) {
        doc.variables.forEach {
            ctx.declaredVariables.add(it.name)
            if(!ctx.variables.containsKey(it.name) && (it.type!="Runtime" || it.value.isNotEmpty())) ctx.variables[it.name]=it.value
        }
        doc.nodes.forEach { n ->
            listOf("targetVar","countVar","indexVar","responseVar","statusVar").forEach { k -> n.data.config[k]?.toString()?.takeIf { it.isNotBlank() }?.let { ctx.declaredVariables.add(target(it)) } }
            (n.data.config["fields"] as? List<*>)?.forEach { (it as? Map<*,*>)?.get("varName")?.let { ctx.declaredVariables.add(target(it)) } }
            (n.data.config["extract"] as? List<*>)?.forEach { (it as? Map<*,*>)?.get("targetVar")?.toString()?.takeIf { it.isNotBlank() }?.let { ctx.declaredVariables.add(target(it)) } }
        }
    }
    fun filter(cfg: Map<String,Any>,ctx: ExecutionContext) {
        val source=cfg["source"]?.toString().orEmpty()
        val items=if(source.trim().startsWith("[")) { val a=json(source) as JSONArray; (0 until a.length()).map { stringify(a.get(it)) } } else source.split(Regex("\\r?\\n"))
        val exact=cfg["excludeExact"]?.toString().orEmpty().lines().map { it.trim().lowercase() }.filter { it.isNotEmpty() }.toSet()
        val contains=cfg["excludeContains"]?.toString().orEmpty().split(',', '\n').map { it.trim().lowercase() }.filter { it.isNotEmpty() }
        val min=integer(cfg["minLength"]?.toString()?.ifBlank { "0" } ?: "0","minLength").toInt()
        val selected=items.map { if(cfg["cleanTrim"]!=false) it.trim() else it }.filter { text ->
            if(cfg["removeEmpty"]!=false && text.isEmpty()) false else {
                val match=text.lowercase() in exact || contains.any { text.lowercase().contains(it) }
                text.length >= min && if(cfg["mode"]=="whitelist") match else !match
            }
        }.let { if(cfg["unique"]!=false) it.distinct() else it }
        ctx.variables[target(cfg["targetVar"])]=if(cfg["outputFormat"]=="lines") selected.joinToString("\n") else JSONArray(selected).toString()
        cfg["countVar"]?.toString()?.takeIf { it.isNotBlank() }?.let { ctx.variables[target(it)]=selected.size.toString() }
    }
}
