package com.example.xem_video.engine

import org.json.JSONArray
import org.json.JSONObject

object ScenarioLogRedactor {
    private val sensitiveName = Regex("password|passwd|secret|token|api.?key|two_?fa|2fa|authorization|cookie", RegexOption.IGNORE_CASE)
    fun mask(text: String, variables: Map<String, Any>): String {
        val secrets = mutableSetOf<String>()
        fun visit(value: Any?, sensitive: Boolean = false) {
            when (value) {
                is JSONObject -> value.keys().forEach { key -> visit(value.opt(key), sensitive || sensitiveName.containsMatchIn(key)) }
                is JSONArray -> (0 until value.length()).forEach { visit(value.opt(it), sensitive) }
                is Map<*, *> -> value.forEach { (key, item) -> visit(item, sensitive || sensitiveName.containsMatchIn(key.toString())) }
                is String -> {
                    if (sensitive && value.isNotEmpty()) secrets.add(value)
                    if (value.length <= 1_000_000 && value.trimStart().startsWith("{")) try { visit(JSONObject(value)) } catch (_: Exception) {}
                    else if (value.length <= 1_000_000 && value.trimStart().startsWith("[")) try { visit(JSONArray(value)) } catch (_: Exception) {}
                }
            }
        }
        variables.forEach { (name, value) -> visit(value, sensitiveName.containsMatchIn(name)) }
        var result = text
        secrets.sortedByDescending { it.length }.forEach { secret ->
            result = if (secret.length >= 4) result.replace(secret, "[ẨN]")
            else Regex("(?<![A-Za-z0-9])" + Regex.escape(secret) + "(?![A-Za-z0-9])").replace(result, "[ẨN]")
        }
        return result
    }
}
