package com.example.xem_video.util

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.BatteryManager
import android.os.Build
import android.provider.Settings
import android.text.TextUtils
import com.example.xem_video.network.ScenarioItem
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

enum class ScriptType(val id: String, val displayName: String, val description: String) {
    DEFAULT("default", "Kịch bản mặc định", "Tự động xem video & Đăng nhập TikTok"),
    SURF_FEED("surf_feed", "Kịch bản lướt TikTok", "Lướt xem video & tương tác ngẫu nhiên"),
    CLEAN_RAM("clean_ram", "Kịch bản dọn dẹp RAM", "Đóng ứng dụng chạy ngầm & dọn RAM"),
    CHECK_ACCOUNTS("check_accounts", "Kịch bản kiểm tra tài khoản", "Kiểm tra danh sách tài khoản đã đăng nhập")
}

object AppUtils {

    const val DEFAULT_SERVER_IP = "http://192.168.100.6/"

    private const val PREFS_NAME = "device_prefs"
    private const val KEY_SERVER_IP = "server_ip"
    private const val KEY_IS_REGISTERED = "is_device_registered"
    private const val KEY_SELECTED_TIKTOK_APPS = "selected_tiktok_apps"
    private const val KEY_OVERLAY_X = "overlay_x"
    private const val KEY_OVERLAY_Y = "overlay_y"
    private const val KEY_IS_DEV_MODE = "is_dev_mode"
    private const val KEY_SERVER_RESPONSE_LOGS = "server_response_logs"

    fun isServerResponseLoggingEnabled(context: Context): Boolean =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).getBoolean(KEY_SERVER_RESPONSE_LOGS, false)

    fun setServerResponseLoggingEnabled(context: Context, enabled: Boolean) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit().putBoolean(KEY_SERVER_RESPONSE_LOGS, enabled).apply()
    }
    private const val KEY_CACHED_SCENARIOS = "cached_scenarios_json"
    private const val KEY_SELECTED_SCENARIO_ID = "selected_scenario_id"
    private const val KEY_SELECTED_SCRIPT = "selected_script"
    private const val KEY_SURF_FEED_DURATION = "surf_feed_duration_seconds"

    fun getSurfFeedDurationSeconds(context: Context): Int {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getInt(KEY_SURF_FEED_DURATION, 300)
    }

    fun saveSurfFeedDurationSeconds(context: Context, durationSec: Int) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().putInt(KEY_SURF_FEED_DURATION, durationSec).apply()
    }

    fun getServerIp(context: Context): String {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val saved = prefs.getString(KEY_SERVER_IP, DEFAULT_SERVER_IP) ?: DEFAULT_SERVER_IP
        if (saved.trim().trimEnd('/') in setOf("http://116.98.78.190", "http://116.98.71.174", "http://27.70.225.222")) {
            prefs.edit().putString(KEY_SERVER_IP, DEFAULT_SERVER_IP).apply()
            return DEFAULT_SERVER_IP
        }
        return saved
    }

    fun saveServerIp(context: Context, ip: String) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().putString(KEY_SERVER_IP, ip).apply()
    }

    fun isDeviceRegisteredLocally(context: Context): Boolean {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getBoolean(KEY_IS_REGISTERED, false)
    }

    fun setDeviceRegisteredLocally(context: Context, registered: Boolean) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().putBoolean(KEY_IS_REGISTERED, registered).apply()
    }

    fun getSelectedTikTokApps(context: Context): Set<String> {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getStringSet(KEY_SELECTED_TIKTOK_APPS, null) ?: emptySet()
    }

    fun saveSelectedTikTokApps(context: Context, selectedApps: Set<String>) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().putStringSet(KEY_SELECTED_TIKTOK_APPS, selectedApps).apply()
    }

    fun getOverlayX(context: Context): Int {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getInt(KEY_OVERLAY_X, 60)
    }

    fun getOverlayY(context: Context): Int {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getInt(KEY_OVERLAY_Y, 200)
    }

    fun saveOverlayPosition(context: Context, x: Int, y: Int) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().putInt(KEY_OVERLAY_X, x).putInt(KEY_OVERLAY_Y, y).apply()
    }

    fun isDevModeUnlocked(context: Context): Boolean {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getBoolean(KEY_IS_DEV_MODE, false)
    }

    fun setDevModeUnlocked(context: Context, unlocked: Boolean) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().putBoolean(KEY_IS_DEV_MODE, unlocked).apply()
    }

    fun getSelectedScriptType(context: Context): ScriptType {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val id = prefs.getString(KEY_SELECTED_SCRIPT, ScriptType.DEFAULT.id) ?: ScriptType.DEFAULT.id
        return ScriptType.entries.find { it.id == id } ?: ScriptType.DEFAULT
    }

    fun saveSelectedScriptType(context: Context, scriptType: ScriptType) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().putString(KEY_SELECTED_SCRIPT, scriptType.id).apply()
    }

    fun saveCachedScenarios(context: Context, scenarios: List<ScenarioItem>) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val array = JSONArray()
        for (item in scenarios) {
            val obj = JSONObject().apply {
                put("id", item.id)
                put("name", item.name)
                put("document", item.document)
                put("updated_at", item.updatedAt)
            }
            array.put(obj)
        }
        prefs.edit().putString(KEY_CACHED_SCENARIOS, array.toString()).apply()
    }

    fun getCachedScenarios(context: Context): List<ScenarioItem> {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val jsonStr = prefs.getString(KEY_CACHED_SCENARIOS, null) ?: return emptyList()
        val list = mutableListOf<ScenarioItem>()
        try {
            val array = JSONArray(jsonStr)
            for (i in 0 until array.length()) {
                val obj = array.getJSONObject(i)
                list.add(
                    ScenarioItem(
                        id = obj.optString("id"),
                        name = obj.optString("name"),
                        document = obj.optString("document"),
                        updatedAt = obj.optString("updated_at")
                    )
                )
            }
        } catch (_: Exception) {}
        return list
    }

    fun saveSelectedScenarioId(context: Context, scenarioId: String) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().putString(KEY_SELECTED_SCENARIO_ID, scenarioId).apply()
    }

    fun getSelectedScenarioId(context: Context): String {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getString(KEY_SELECTED_SCENARIO_ID, "") ?: ""
    }

    fun extractPackageName(appString: String): String {
        return if (appString.contains("(") && appString.contains(")")) {
            appString.substringAfter("(").substringBefore(")").trim()
        } else {
            appString.trim()
        }
    }

    /**
     * Checks if the Accessibility Service is enabled in system settings.
     */
    fun isAccessibilityServiceEnabled(context: Context, serviceClass: Class<out AccessibilityService>): Boolean {
        val expectedComponentName = "${context.packageName}/${serviceClass.name}"
        val enabledServicesSetting = Settings.Secure.getString(
            context.contentResolver,
            Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
        ) ?: return false

        val colonSplitter = TextUtils.SimpleStringSplitter(':')
        colonSplitter.setString(enabledServicesSetting)

        while (colonSplitter.hasNext()) {
            val componentName = colonSplitter.next()
            if (componentName.equals(expectedComponentName, ignoreCase = true)) {
                return true
            }
        }
        return false
    }

    /**
     * Opens Accessibility Settings so the user can enable the service.
     */
    fun openAccessibilitySettings(context: Context) {
        val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }

    /**
     * Retrieves unique Android Device ID.
     */
    fun getDeviceId(context: Context): String {
        return try {
            Settings.Secure.getString(context.contentResolver, Settings.Secure.ANDROID_ID) ?: "DEV_01"
        } catch (e: Exception) {
            "DEV_01"
        }
    }

    /**
     * Retrieves current battery percentage.
     */
    fun getBatteryPercentage(context: Context): Int {
        return try {
            val bm = context.getSystemService(Context.BATTERY_SERVICE) as? BatteryManager
            val level = bm?.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY) ?: 85
            if (level in 0..100) level else 85
        } catch (e: Exception) {
            85
        }
    }

    /**
     * Retrieves device display name.
     */
    fun getDeviceName(): String {
        val manufacturer = Build.MANUFACTURER
        val model = Build.MODEL
        return if (model.lowercase().startsWith(manufacturer.lowercase())) {
            model.replaceFirstChar { if (it.isLowerCase()) it.titlecase(Locale.getDefault()) else it.toString() }
        } else {
            "${manufacturer.replaceFirstChar { if (it.isLowerCase()) it.titlecase(Locale.getDefault()) else it.toString() }} $model"
        }
    }

    /**
     * Known TikTok package names or keywords.
     */
    private val knownTikTokPackages = listOf(
        "com.zhiliaoapp.musically",      // TikTok Global
        "com.ss.android.ugc.trill",      // TikTok Asia
        "com.ss.android.ugc.aweme",      // Douyin
        "com.zhiliaoapp.musically.go",   // TikTok Lite
        "com.vng.tiktok",
        "com.ss.android.ugc.aweme.lite"
    )

    /**
     * Returns a list of installed TikTok apps found on the device.
     */
    fun getInstalledTikTokApps(context: Context): List<String> {
        val pm = context.packageManager
        val installedTikTokApps = mutableListOf<String>()

        try {
            val packages = pm.getInstalledApplications(PackageManager.GET_META_DATA)
            for (appInfo in packages) {
                val pkgName = appInfo.packageName.lowercase()
                val label = pm.getApplicationLabel(appInfo).toString().lowercase()

                val isTikTok = knownTikTokPackages.contains(pkgName) ||
                        pkgName.contains("tiktok") ||
                        pkgName.contains("musically") ||
                        pkgName.contains("trill") ||
                        label.contains("tiktok")

                if (isTikTok) {
                    val appLabel = pm.getApplicationLabel(appInfo).toString()
                    installedTikTokApps.add("$appLabel (${appInfo.packageName})")
                }
            }
        } catch (e: Exception) {
            for (pkg in knownTikTokPackages) {
                try {
                    val info = pm.getApplicationInfo(pkg, 0)
                    val label = pm.getApplicationLabel(info).toString()
                    installedTikTokApps.add("$label ($pkg)")
                } catch (_: PackageManager.NameNotFoundException) {
                }
            }
        }

        return installedTikTokApps
    }
}
