package com.example.xem_video.network

import java.nio.ByteBuffer
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/** RFC 6238, SHA-1, six digits, 30-second period. No secret leaves the device. */
object Totp {
    fun generate(secret: String, epochSeconds: Long = System.currentTimeMillis() / 1000): String {
        require(epochSeconds >= 0) { "Thời gian không hợp lệ" }
        val text = secret.filterNot { it.isWhitespace() }.uppercase(java.util.Locale.ROOT).trimEnd('=')
        require(text.isNotEmpty()) { "Thiếu secret 2FA" }
        val alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
        val bytes = java.io.ByteArrayOutputStream()
        var buffer = 0
        var bits = 0
        for (char in text) {
            val value = alphabet.indexOf(char)
            require(value >= 0) { "Secret 2FA không phải Base32" }
            buffer = (buffer shl 5) or value
            bits += 5
            if (bits >= 8) {
                bits -= 8
                bytes.write((buffer shr bits) and 255)
                buffer = buffer and ((1 shl bits) - 1)
            }
        }
        require(bytes.size() > 0 && buffer == 0 && text.length % 8 in setOf(0, 2, 4, 5, 7)) { "Secret 2FA bị thiếu hoặc sai" }
        val mac = Mac.getInstance("HmacSHA1")
        mac.init(SecretKeySpec(bytes.toByteArray(), "HmacSHA1"))
        val hash = mac.doFinal(ByteBuffer.allocate(8).putLong(epochSeconds / 30).array())
        val offset = hash.last().toInt() and 15
        val binary = ((hash[offset].toInt() and 127) shl 24) or
            ((hash[offset + 1].toInt() and 255) shl 16) or
            ((hash[offset + 2].toInt() and 255) shl 8) or (hash[offset + 3].toInt() and 255)
        return (binary % 1_000_000).toString().padStart(6, '0')
    }
}
