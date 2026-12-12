package com.example.xem_video

import com.example.xem_video.engine.*
import org.json.*
import org.junit.Assert.*
import org.junit.Test
import java.io.File

class CardConfigTransportTest {
    @Test fun allWebCardFieldsReachAndroidParserUnchanged() {
        val text = File("../../../tests/fixtures/all-card-configs.json").readText()
        val json = JSONObject(text)
        val document = FlowParser.parseJson(text)
        ScenarioContract.validate(document)
        assertEquals(ScenarioContract.types, document.nodes.filter { it.type != "START" }.map { it.type }.toSet())
        fun canonical(value: Any?): String = when (value) {
            is JSONObject -> value.keys().asSequence().sorted().joinToString(",", "{", "}") { it + ":" + canonical(value.get(it)) }
            is JSONArray -> (0 until value.length()).joinToString(",", "[", "]") { canonical(value.get(it)) }
            is Map<*,*> -> value.entries.sortedBy { it.key.toString() }.joinToString(",", "{", "}") { it.key.toString() + ":" + canonical(it.value) }
            is List<*> -> value.joinToString(",", "[", "]") { canonical(it) }
            is Number -> value.toString().toBigDecimal().stripTrailingZeros().toPlainString()
            else -> value.toString()
        }
        val nodes = json.getJSONArray("nodes")
        for (i in 0 until nodes.length()) {
            val node = nodes.getJSONObject(i)
            if (node.getString("type") == "START") continue
            val actual = document.nodes.single { it.id == node.getString("id") }
            assertEquals(node.getString("type"), canonical(node.getJSONObject("config")), canonical(actual.data.config))
        }
    }
}
