package com.example.xem_video.engine

/** One-based position in the matches of the supported descendant XPath selector. */
data class XPathSelection(val query: String, val index: Int? = null) {
    fun <T> select(matches: List<T>): List<T> = index?.let { position ->
        matches.getOrNull(position - 1)?.let { listOf(it) } ?: emptyList()
    } ?: matches

    companion object {
        fun parse(raw: String): XPathSelection {
            val trimmed = raw.trim().let { if (it.startsWith("xpath:", ignoreCase = true)) it.substring(6).trim() else it }
            val wrapper = Regex("""^\((.+)\)\[\s*([+-]?\d+)\s*\]$""").matchEntire(trimmed)
            val trailing = wrapper ?: Regex("""^(.+)\[\s*([+-]?\d+)\s*\]$""").matchEntire(trimmed)
            if (trailing == null) return XPathSelection(trimmed)
            val position = trailing.groupValues[2].toIntOrNull()
            require(position != null && position >= 1) { "Chỉ số XPath phải là số nguyên từ 1 đến ${Int.MAX_VALUE}" }
            return XPathSelection(trailing.groupValues[1].trim(), position)
        }
    }
}
