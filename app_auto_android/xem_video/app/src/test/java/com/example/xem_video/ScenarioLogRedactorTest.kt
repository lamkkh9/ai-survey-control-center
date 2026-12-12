package com.example.xem_video

import com.example.xem_video.engine.ScenarioLogRedactor
import org.junit.Assert.*
import org.junit.Test

class ScenarioLogRedactorTest {
    @Test fun accountSecretsAreMaskedEvenWhenOnlyListVariableExists() {
        val accounts = """[{"username":"visible-user","password":"example-password","twoFa":"EXAMPLE2FA"}]"""
        val result = ScenarioLogRedactor.mask(accounts, mapOf("accounts" to accounts))
        assertTrue(result.contains("visible-user"))
        assertFalse(result.contains("example-password"))
        assertFalse(result.contains("EXAMPLE2FA"))
        assertEquals("Password=[ẨN]", ScenarioLogRedactor.mask("Password=123", mapOf("password" to "123")))
        assertEquals("USERNAME=visible-user", ScenarioLogRedactor.mask("USERNAME=visible-user", mapOf("accounts" to accounts)))
    }
}
