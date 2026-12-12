package com.example.xem_video

import com.example.xem_video.engine.ScenarioSystemVariables
import com.example.xem_video.network.AccountItem
import com.example.xem_video.network.DeviceSettings
import org.json.JSONObject
import org.json.JSONArray
import org.junit.Assert.*
import org.junit.Test

class ScenarioSystemVariablesTest {
    @Test fun serverSettingsAreAvailableWithoutCardDeclarationsAndPreserveUnits() {
        val settings = DeviceSettings(7, 4, 21, 42, 12, 8, 2000, 4)
        val values = ScenarioSystemVariables.build(emptyList(), emptyList(), "server", "device", "Phone", 73, settings)
        val raw = JSONObject(values.getValue("settings"))
        assertEquals(7, raw.getInt("open_link_delay"))
        assertEquals("7",values["open_link_delay"])
        assertEquals("7000",values["open_link_delay_ms"])
        assertEquals("4000",values["video_load_delay_ms"])
        assertEquals("21000",values["watch_time_min_ms"])
        assertEquals("42000",values["watch_time_max_ms"])
        assertEquals("8",values["rest_time_minutes"])
        assertEquals("480000",values["rest_time_ms"])
        assertEquals("12",values["views_before_rest"])
        assertEquals("2000",values["max_views_per_video"])
        assertEquals("4",values["default_scenario_id"])
        assertEquals(values["settings"],values["settings_json"])
        val runtime = values.toMutableMap()
        runtime.putAll(ScenarioSystemVariables.build(emptyList(),emptyList(),"server","device","Phone",73,settings.copy(openLinkDelay=9)))
        assertEquals("9000",runtime["open_link_delay_ms"])
    }
    @Test fun includesEveryAppAndAccountRegardlessOfStatusOrCardUsage() {
        val accounts = listOf(AccountItem(1, "same", "p1", "f1", "LIVE"), AccountItem(2, "same", "p2", "f2", "DIE"))
        val values = ScenarioSystemVariables.build(listOf("com.one", "com.two"), accounts, "localhost:9999/", "device", "Phone", 73)
        assertEquals(2, JSONArray(values.getValue("selected_apps")).length())
        assertEquals(values["selected_apps"], values["selected_tiktok_apps"])
        assertEquals(values["selected_apps"], values["tiktok_apps"])
        val items = JSONArray(values.getValue("accounts"))
        assertEquals(2, items.length())
        assertEquals("DIE", items.getJSONObject(1).getString("status"))
        assertEquals("p2", items.getJSONObject(1).getString("password"))
        assertEquals("f2", items.getJSONObject(1).getString("two_fa"))
        assertEquals(2, items.getJSONObject(1).getInt("id"))
        assertEquals(values["accounts"], values["accounts_json"])
        assertEquals(2, JSONArray(values.getValue("raw_accounts")).length())
        assertEquals(values["raw_accounts"], values["account_usernames"])
        assertEquals("p1", values["password"])
        assertEquals("http://localhost:9999", values["server_ip"])
        assertEquals("73", values["battery"])
    }

    @Test fun emptyListsClearStaleDefaultsAndCanBeLoadedWithoutDeclarations() {
        val values = ScenarioSystemVariables.build(emptyList(), emptyList(), "https://server", "device", "Phone", 10)
        val runtime = mutableMapOf("password" to "old-password", "accounts" to "old-list", "CUSTOM" to "keep")
        runtime.putAll(values)
        assertEquals("[]", runtime["accounts"])
        assertEquals("[]", runtime["selected_apps"])
        assertEquals("[]", runtime["raw_accounts"])
        for (key in listOf("username", "password", "twoFa", "two_fa", "2fa")) assertEquals("", runtime[key])
        assertEquals("keep", runtime["CUSTOM"])
    }
}
