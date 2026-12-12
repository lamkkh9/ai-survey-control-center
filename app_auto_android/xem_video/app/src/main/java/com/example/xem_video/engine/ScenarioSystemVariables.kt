package com.example.xem_video.engine

import com.example.xem_video.network.AccountItem
import com.example.xem_video.network.DeviceSettings
import org.json.JSONArray
import org.json.JSONObject

/** Fresh per-run values, independent of variable declarations or card usage. */
object ScenarioSystemVariables {
    fun build(
        selectedApps: List<String>, accounts: List<AccountItem>, serverIp: String,
        deviceId: String, deviceName: String, battery: Int,
        settings: DeviceSettings = DeviceSettings()
    ): Map<String, String> {
        val apps = JSONArray(selectedApps).toString()
        val accountList = JSONArray()
        val usernames = JSONArray()
        accounts.forEach { account ->
            accountList.put(JSONObject().apply {
                put("id", account.id)
                put("username", account.username)
                put("password", account.password)
                put("twoFa", account.twoFa)
                put("two_fa", account.twoFa)
                put("status", account.status)
            })
            usernames.put(account.username)
        }
        val first = accounts.firstOrNull()
        val settingValues = mapOf(
            "open_link_delay" to settings.openLinkDelay,
            "video_load_delay" to settings.videoLoadDelay,
            "watch_time_min" to settings.watchTimeMin,
            "watch_time_max" to settings.watchTimeMax,
            "views_before_rest" to settings.viewsBeforeRest,
            "rest_time_minutes" to settings.restTimeMinutes,
            "max_views_per_video" to settings.maxViewsPerVideo,
            "default_scenario_id" to settings.defaultScenarioId
        )
        val settingsJson = JSONObject().apply { settingValues.forEach { (key,value) -> put(key,value) } }.toString()
        val timingMs = mapOf(
            "open_link_delay_ms" to settings.openLinkDelay.toLong() * 1000,
            "video_load_delay_ms" to settings.videoLoadDelay.toLong() * 1000,
            "watch_time_min_ms" to settings.watchTimeMin.toLong() * 1000,
            "watch_time_max_ms" to settings.watchTimeMax.toLong() * 1000,
            "rest_time_ms" to settings.restTimeMinutes.toLong() * 60000
        )
        return mapOf(
            "selected_tiktok_apps" to apps, "selected_apps" to apps, "tiktok_apps" to apps,
            "accounts" to accountList.toString(), "accounts_json" to accountList.toString(),
            "raw_accounts" to usernames.toString(), "account_usernames" to usernames.toString(),
            "username" to (first?.username ?: ""), "password" to (first?.password ?: ""),
            "twoFa" to (first?.twoFa ?: ""), "two_fa" to (first?.twoFa ?: ""), "2fa" to (first?.twoFa ?: ""),
            "server_ip" to (if (serverIp.startsWith("http://") || serverIp.startsWith("https://")) serverIp else "http://$serverIp").trimEnd('/'),
            "device_id" to deviceId, "device_name" to deviceName, "battery" to battery.toString()
        ) + settingValues.mapValues { it.value.toString() } + timingMs.mapValues { it.value.toString() } +
            mapOf("settings" to settingsJson, "settings_json" to settingsJson)
    }
}
