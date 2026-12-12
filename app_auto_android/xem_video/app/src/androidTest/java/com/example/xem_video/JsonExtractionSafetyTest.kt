package com.example.xem_video

import com.example.xem_video.engine.*
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class JsonExtractionSafetyTest {
    @Test fun strictExtractionFailsAtomicallyAndLegacyEmptyStillWorks() {
        val root = JSONArray("""[{"username":"first","nullable":null}]""")
        val ctx = ExecutionContext(variables = mutableMapOf("index" to "1", "USERNAME" to "keep", "FIRST" to "old"))
        val rows = listOf(mapOf("path" to "[0].username", "targetVar" to "FIRST"), mapOf("path" to "[{{index}}].username", "targetVar" to "USERNAME"))
        assertThrows(ActionException::class.java) { ScenarioValues.extract(root, rows, ctx, true) }
        assertEquals("keep", ctx.variables["USERNAME"])
        assertEquals("old", ctx.variables["FIRST"])
        ScenarioValues.extract(root, rows, ctx)
        assertEquals("first", ctx.variables["FIRST"])
        assertEquals("", ctx.variables["USERNAME"])
        ScenarioValues.extract(root, listOf(mapOf("path" to "[0].nullable", "targetVar" to "NULL_VALUE")), ctx, true)
        assertEquals("", ctx.variables["NULL_VALUE"])
    }

    @Test fun whitelistNeverRetainsItemsBelowMinimumLength() {
        val ctx = ExecutionContext()
        ScenarioValues.filter(mapOf("source" to "a\nalpha\nbeta", "targetVar" to "FILTERED", "mode" to "whitelist", "minLength" to "3", "excludeContains" to "a", "removeEmpty" to true, "unique" to false, "outputFormat" to "json"), ctx)
        val list = JSONArray(ctx.variables["FILTERED"].toString())
        assertEquals(2, list.length())
        assertEquals("alpha", list.getString(0))
        assertEquals("beta", list.getString(1))
    }
}
