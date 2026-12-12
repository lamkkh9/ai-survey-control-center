package com.example.xem_video

import com.example.xem_video.engine.*
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Test
import java.io.File

/** Runs the repaired private graph with synthetic accounts/UI/HTTP. No real login. */
class AutoTiktokRepairTest {
    private fun document(): FlowDocument {
        val file = File("../../../.local-backups/auto_tiktok-repaired.json")
        assumeTrue("Private user graph is not included in Git", file.exists())
        return FlowParser.parseJson(file.readText())
    }
    private fun context() = ExecutionContext(variables = mutableMapOf(
        "selected_tiktok_apps" to "[\"demo.app\"]", "server_ip" to "http://demo.invalid:9999",
        "accounts" to """[{"username":"disabled_demo","password":"DEMO","twoFa":"FIRST_DEMO_SECRET","two_fa":"FIRST_DEMO_SECRET","status":"DIE"},{"username":"demo_user","password":"DEMO_PASS","twoFa":"SECOND_DEMO_SECRET","two_fa":"SECOND_DEMO_SECRET","status":"LIVE"}]""",
        "OPEN_LINK_DELAY_MS" to "0", "VIDEO_LOAD_DELAY_MS" to "0", "WATCH_TIME_MIN_MS" to "0", "WATCH_TIME_MAX_MS" to "0"
    ))
    private class Host(var loggedIn: Boolean = true, val total: Int = 2, val twoFa: Boolean = false, val unknown: Boolean = false, val apiFails: Boolean = false, val fallback: Boolean = false) : ScenarioHost {
        val opened = mutableListOf<String>()
        val selectedAccounts = mutableListOf<String>()
        val twoFaUrls = mutableListOf<String>()
        override suspend fun waitMs(ms: Long) {}
        override suspend fun loadScenario(idOrName: String): FlowDocument = error("No external scenario")
        override suspend fun execute(node: FlowNode, config: Map<String, Any>, context: ExecutionContext): CardResult {
            when(node.type) {
                "ELEMENT_EXISTS" -> {
                    val present = when {
                        node.id == "repair-login-title" -> !loggedIn && !unknown
                        node.id.endsWith("7atng") -> !loggedIn && !unknown
                        node.id.endsWith("dzvug") -> false
                        node.id.endsWith("mg99g") -> loggedIn && !unknown
                        node.id.endsWith("tua7n") -> false
                        node.id.endsWith("o7jxb") || node.id == "repair-login-rate-limit" -> false
                        node.id.endsWith("cyl2i") -> twoFa
                        else -> true
                    }
                    return CardResult(if(present) "TRUE" else "FALSE")
                }
                "SCROLL_UNTIL" -> return CardResult("THAY")
                "GET_ELEMENT_TEXT" -> context.variables["user_name_logged"] = """["Chuyển đổi tài khoản","demo_user","junk_label","demo_user"]"""
                "TAP" -> {
                    if(node.id.endsWith("8fn7a")) selectedAccounts.add(context.variables["user_name_logging"].toString())
                    if(node.id.endsWith("g0a3z") || (!twoFa && (node.id.endsWith("x1yln") || node.id.endsWith("b1i5x")))) loggedIn=true
                }
                "LAUNCH_APP" -> if(config["launchMode"] == "deeplink") {
                    val uri = config["deeplink"].toString()
                    if(fallback && uri.startsWith("tiktok:")) throw ActionException("Fixture deeplink unavailable")
                    opened.add(uri)
                }
                "HTTP_REQUEST" -> {
                    val url=config["url"].toString()
                    if(url.startsWith("https://2fa.live/")) {
                        twoFaUrls.add(url)
                        ScenarioValues.extract(JSONObject("""{"token":"123456"}"""),config["extract"],context,true)
                        return CardResult("THANH_CONG")
                    }
                    assertEquals("http://demo.invalid:9999/api/v1/video/uncompleted",url)
                    context.variables["VIDEO_HTTP_STATUS"] = if(apiFails) "503" else "200"
                    if(apiFails) return CardResult("THAT_BAI")
                    val videos=(0 until total).joinToString(",") { """{"video_id":"$it","url":"https://demo.invalid/video/$it"}""" }
                    ScenarioValues.extract(JSONObject("""{"total":$total,"videos":[$videos]}"""),config["extract"],context,true)
                    return CardResult("THANH_CONG")
                }
            }
            return CardResult()
        }
    }
    @Test fun assignedUsersOnlyAndEveryVideoOpensThenCallerFinishes() = runBlocking {
        val host=Host(); val runner=ScriptRunner(host,document(),context=context())
        val logs=mutableListOf<String>()
        val result=runner.runScript(onLog={logs.add(it)})
        assertTrue(result.error,result.success)
        assertEquals(logs.joinToString("\n"),listOf("demo_user"),host.selectedAccounts)
        assertEquals(listOf("tiktok://aweme/detail/0","tiktok://aweme/detail/1"),host.opened)
        assertEquals("False",runner.context.variables["video_status"])
    }
    @Test fun emptyVideoListAndApiFailureReturnToCaller() = runBlocking {
        for(host in listOf(Host(total=0),Host(apiFails=true))) {
            val result=ScriptRunner(host,document(),context=context()).runScript()
            assertTrue(result.error,result.success); assertTrue(host.opened.isEmpty())
        }
    }
    @Test fun loginUsesCurrentAccountSecretAndContinuesAfterTwoFa() = runBlocking {
        val host=Host(loggedIn=false,twoFa=true)
        val result=ScriptRunner(host,document(),context=context()).runScript()
        assertTrue(result.error,result.success)
        assertEquals(listOf("https://2fa.live/tok/SECOND_DEMO_SECRET"),host.twoFaUrls)
        assertEquals(2,host.opened.size)
    }
    @Test fun unknownLoginStateDoesNotOpenVideos() = runBlocking {
        val host=Host(unknown=true)
        val result=ScriptRunner(host,document(),context=context()).runScript()
        assertTrue(result.error,result.success); assertTrue(host.opened.isEmpty())
    }
    @Test fun loginWithoutTwoFaAlsoVerifiesThenViews() = runBlocking {
        val host=Host(loggedIn=false,twoFa=false)
        val result=ScriptRunner(host,document(),context=context()).runScript()
        assertTrue(result.error,result.success)
        assertTrue(host.twoFaUrls.isEmpty())
        assertEquals(2,host.opened.size)
    }
    @Test fun noAssignedAccountsDoesNotRunUiAccounts() = runBlocking {
        val host=Host(); val ctx=context(); ctx.variables["accounts"]="[]"
        val result=ScriptRunner(host,document(),context=ctx).runScript()
        assertTrue(result.error,result.success)
        assertTrue(host.selectedAccounts.isEmpty()); assertTrue(host.opened.isEmpty())
    }
    @Test fun failedDeeplinkUsesOriginalUrl() = runBlocking {
        val host=Host(fallback=true)
        val result=ScriptRunner(host,document(),context=context()).runScript()
        assertTrue(result.error,result.success)
        assertEquals(listOf("https://demo.invalid/video/0","https://demo.invalid/video/1"),host.opened)
    }
}
