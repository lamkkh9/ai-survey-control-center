package com.example.xem_video.engine

/** Sequential Unicode code-point chunks; preserves whitespace and surrogate pairs. */
class CharacterSplitter(val source: String, val size: Int) {
    init { require(size in 1..100000) { "Số ký tự mỗi lần phải từ 1 đến 100000" } }
    private var offset = 0
    private var remaining = source.codePointCount(0, source.length)
    val count = (remaining + size - 1) / size

    fun next(): String? {
        if (remaining == 0) return null
        val length = minOf(size, remaining)
        val end = source.offsetByCodePoints(offset, length)
        val chunk = source.substring(offset, end)
        offset = end
        remaining -= length
        return chunk
    }
}
