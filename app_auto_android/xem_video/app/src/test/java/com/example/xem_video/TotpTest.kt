package com.example.xem_video

import com.example.xem_video.network.Totp
import org.junit.Assert.assertEquals
import org.junit.Test

class TotpTest {
    private val secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"
    @Test fun rfc6238Sha1VectorsTruncatedToSixDigits() {
        for ((time, expected) in listOf(59L to "287082", 1111111109L to "081804", 1111111111L to "050471", 1234567890L to "005924", 2000000000L to "279037", 20000000000L to "353130")) {
            assertEquals(expected, Totp.generate(secret, time))
        }
    }
    @Test fun acceptsSpacesAndLowercase() {
        assertEquals(Totp.generate(secret, 59), Totp.generate(secret.lowercase().chunked(4).joinToString(" "), 59))
    }
    @Test(expected = IllegalArgumentException::class) fun rejectsInvalidSecret() { Totp.generate("not-a-secret", 59) }
}
