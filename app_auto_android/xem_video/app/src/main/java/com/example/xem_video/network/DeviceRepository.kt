package com.example.xem_video.network

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit

class DeviceRepository {

    private val client = OkHttpClient.Builder()
        .addInterceptor(BackendAccess.interceptor)
        .followRedirects(false)
        .followSslRedirects(false)
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(10, TimeUnit.SECONDS)
        .build()

    suspend fun registerDevice(
        baseUrl: String,
        deviceId: String,
        deviceName: String,
        battery: Int
    ): RegisterDeviceResult = withContext(Dispatchers.IO) {
        try {
            val formattedBaseUrl = sanitizeUrl(baseUrl)
            val url = "$formattedBaseUrl/api/v1/device/register"

            val jsonBody = JSONObject().apply {
                put("device_id", deviceId)
                put("device_name", deviceName)
                put("battery", battery)
            }

            val requestBody = jsonBody.toString().toRequestBody("application/json; charset=utf-8".toMediaType())
            val request = Request.Builder()
                .url(url)
                .post(requestBody)
                .build()

            val response = client.newCall(request).execute()
            val responseText = response.body?.string() ?: ""

            if (!response.isSuccessful || responseText.isBlank()) {
                return@withContext RegisterDeviceResult(
                    status = "error",
                    message = "HTTP ${response.code}",
                    rawResponse = responseText,
                    errorMessage = "Lỗi kết nối HTTP ${response.code}"
                )
            }

            val jsonResponse = JSONObject(responseText)
            val status = jsonResponse.optString("status")
            val message = jsonResponse.optString("message")
            val isNew = jsonResponse.optBoolean("is_new", false)

            RegisterDeviceResult(
                status = status,
                message = message,
                isNew = isNew,
                rawResponse = responseText
            )
        } catch (e: Exception) {
            RegisterDeviceResult(
                status = "error",
                message = e.localizedMessage ?: "Lỗi kết nối server",
                rawResponse = e.stackTraceToString(),
                errorMessage = e.localizedMessage ?: "Không thể kết nối tới server"
            )
        }
    }

    suspend fun getDeviceConfig(
        baseUrl: String,
        deviceId: String
    ): DeviceConfigResult = withContext(Dispatchers.IO) {
        try {
            val formattedBaseUrl = sanitizeUrl(baseUrl)
            val url = "$formattedBaseUrl/api/v1/device/get-config/$deviceId"

            val request = Request.Builder()
                .url(url)
                .get()
                .build()

            val response = client.newCall(request).execute()
            val responseText = response.body?.string() ?: ""

            if (!response.isSuccessful || responseText.isBlank()) {
                var errorMsg = "HTTP ${response.code}"
                try {
                    if (responseText.isNotBlank()) {
                        val jsonErr = JSONObject(responseText)
                        val detail = jsonErr.optString("detail")
                        if (detail.isNotBlank()) {
                            errorMsg = detail
                        }
                    }
                } catch (_: Exception) {}

                return@withContext DeviceConfigResult(
                    status = "error",
                    rawResponse = responseText,
                    errorMessage = errorMsg
                )
            }

            val jsonResponse = JSONObject(responseText)
            val status = jsonResponse.optString("status")
            val totalAccounts = jsonResponse.optInt("total_accounts", 0)

            // Parse Device Info
            val deviceInfoObj = jsonResponse.optJSONObject("device_info") ?: JSONObject()
            val deviceInfo = DeviceInfo(
                id = deviceInfoObj.optInt("id", 0),
                deviceId = deviceInfoObj.optString("device_id", ""),
                deviceName = deviceInfoObj.optString("device_name", ""),
                status = deviceInfoObj.optString("status", ""),
                battery = deviceInfoObj.optInt("battery", 0),
                scenarioId = if (deviceInfoObj.isNull("scenario_id")) null else deviceInfoObj.optString("scenario_id")
            )

            // Parse Accounts
            val accountsList = mutableListOf<AccountItem>()
            val accountsArray = jsonResponse.optJSONArray("accounts") ?: JSONArray()
            for (i in 0 until accountsArray.length()) {
                val accObj = accountsArray.getJSONObject(i)
                accountsList.add(
                    AccountItem(
                        id = accObj.optInt("id"),
                        username = accObj.optString("username"),
                        password = accObj.optString("password"),
                        twoFa = accObj.optString("two_fa"),
                        status = accObj.optString("status", "LIVE")
                    )
                )
            }

            // Parse Settings
            val settingsObj = jsonResponse.optJSONObject("settings") ?: JSONObject()
            val settings = DeviceSettings(
                openLinkDelay = settingsObj.optInt("open_link_delay", 5),
                videoLoadDelay = settingsObj.optInt("video_load_delay", 3),
                watchTimeMin = settingsObj.optInt("watch_time_min", 15),
                watchTimeMax = settingsObj.optInt("watch_time_max", 30),
                viewsBeforeRest = settingsObj.optInt("views_before_rest", 10),
                restTimeMinutes = settingsObj.optInt("rest_time_minutes", 5),
                maxViewsPerVideo = settingsObj.optInt("max_views_per_video", 1000),
                defaultScenarioId = settingsObj.optInt("default_scenario_id", -1)
            )

            // Parse Scenario
            val scenarioObj = jsonResponse.optJSONObject("scenario") ?: JSONObject()
            val docObj = scenarioObj.optJSONObject("document")
            val scenario = DeviceScenario(
                isAssigned = scenarioObj.has("id") && !scenarioObj.isNull("id"),
                id = scenarioObj.optString("id", "-1"),
                name = scenarioObj.optString("name", "Kịch bản mặc định của App"),
                document = docObj?.toString(),
                updatedAt = if (scenarioObj.isNull("updated_at")) null else scenarioObj.optString("updated_at"),
                useAppDefault = scenarioObj.optString("id") == "-1" && scenarioObj.optBoolean("use_app_default", false)
            )

            DeviceConfigResult(
                status = status,
                totalAccounts = totalAccounts,
                accounts = accountsList,
                settings = settings,
                deviceInfo = deviceInfo,
                scenario = scenario,
                rawResponse = responseText
            )
        } catch (e: Exception) {
            DeviceConfigResult(
                status = "error",
                rawResponse = e.stackTraceToString(),
                errorMessage = e.localizedMessage ?: "Không thể kết nối tới server"
            )
        }
    }

    suspend fun updateAccountStatus(
        baseUrl: String,
        username: String,
        status: String
    ): UpdateAccountStatusResult = withContext(Dispatchers.IO) {
        try {
            val formattedBaseUrl = sanitizeUrl(baseUrl)
            val url = "$formattedBaseUrl/api/v1/account/update-status"

            val jsonBody = JSONObject().apply {
                put("username", username)
                put("status", status)
            }

            val requestBody = jsonBody.toString().toRequestBody("application/json; charset=utf-8".toMediaType())
            val request = Request.Builder()
                .url(url)
                .post(requestBody)
                .build()

            val response = client.newCall(request).execute()
            val responseText = response.body?.string() ?: ""

            val jsonResponse = if (responseText.isNotBlank()) JSONObject(responseText) else JSONObject()
            val respStatus = jsonResponse.optString("status", if (response.isSuccessful) "success" else "error")
            val message = jsonResponse.optString("message")

            UpdateAccountStatusResult(
                status = respStatus,
                message = message,
                rawResponse = responseText
            )
        } catch (e: Exception) {
            UpdateAccountStatusResult(
                status = "error",
                message = e.localizedMessage ?: "Lỗi cập nhật trạng thái acc",
                rawResponse = e.stackTraceToString()
            )
        }
    }

    suspend fun recordAccountLogin(
        baseUrl: String,
        username: String,
        deviceId: String = ""
    ): UpdateAccountStatusResult = withContext(Dispatchers.IO) {
        try {
            val formattedBaseUrl = sanitizeUrl(baseUrl)
            val url = "$formattedBaseUrl/api/v1/account/record-login"

            val jsonBody = JSONObject().apply {
                put("username", username)
                if (deviceId.isNotBlank()) put("device_id", deviceId)
                put("status", "LIVE")
            }

            val requestBody = jsonBody.toString().toRequestBody("application/json; charset=utf-8".toMediaType())
            val request = Request.Builder()
                .url(url)
                .post(requestBody)
                .build()

            val response = client.newCall(request).execute()
            val responseText = response.body?.string() ?: ""

            val jsonResponse = if (responseText.isNotBlank()) JSONObject(responseText) else JSONObject()
            val respStatus = jsonResponse.optString("status", if (response.isSuccessful) "success" else "error")
            val message = jsonResponse.optString("message")

            UpdateAccountStatusResult(
                status = respStatus,
                message = message,
                rawResponse = responseText
            )
        } catch (e: Exception) {
            UpdateAccountStatusResult(
                status = "error",
                message = e.localizedMessage ?: "Lỗi ghi nhận đăng nhập",
                rawResponse = e.stackTraceToString()
            )
        }
    }

    suspend fun getBatchVideoStatus(
        baseUrl: String,
        videoIds: List<String>
    ): BatchStatusResult = withContext(Dispatchers.IO) {
        try {
            val formattedBaseUrl = sanitizeUrl(baseUrl)
            val url = "$formattedBaseUrl/api/v1/video/batch-status"

            val jsonArray = JSONArray()
            for (id in videoIds) {
                jsonArray.put(id)
            }

            val jsonBody = JSONObject().apply {
                put("video_ids", jsonArray)
            }

            val requestBody = jsonBody.toString().toRequestBody("application/json; charset=utf-8".toMediaType())
            val request = Request.Builder()
                .url(url)
                .post(requestBody)
                .build()

            val response = client.newCall(request).execute()
            val responseText = response.body?.string() ?: ""

            if (!response.isSuccessful || responseText.isBlank()) {
                return@withContext BatchStatusResult(
                    status = "error",
                    message = "HTTP ${response.code}",
                    rawResponse = responseText
                )
            }

            val jsonResponse = JSONObject(responseText)
            val respStatus = jsonResponse.optString("status")
            val totalRequested = jsonResponse.optInt("total_requested", 0)

            val dataList = mutableListOf<BatchVideoItem>()
            val dataArray = jsonResponse.optJSONArray("data") ?: JSONArray()
            for (i in 0 until dataArray.length()) {
                val itemObj = dataArray.getJSONObject(i)
                dataList.add(
                    BatchVideoItem(
                        videoId = itemObj.optString("video_id"),
                        url = itemObj.optString("url"),
                        currentViews = itemObj.optInt("current_views"),
                        targetViews = itemObj.optInt("target_views"),
                        progressPercent = itemObj.optDouble("progress_percent", 0.0),
                        status = itemObj.optString("status"),
                        message = itemObj.optString("message")
                    )
                )
            }

            BatchStatusResult(
                status = respStatus,
                totalRequested = totalRequested,
                data = dataList,
                rawResponse = responseText
            )
        } catch (e: Exception) {
            BatchStatusResult(
                status = "error",
                message = e.localizedMessage ?: "Lỗi kiểm tra batch video status",
                rawResponse = e.stackTraceToString()
            )
        }
    }

    suspend fun getUncompletedVideos(baseUrl: String): UncompletedVideosResult = withContext(Dispatchers.IO) {
        try {
            val formattedBaseUrl = sanitizeUrl(baseUrl)
            val url = "$formattedBaseUrl/api/v1/video/uncompleted"

            val request = Request.Builder()
                .url(url)
                .get()
                .build()

            val response = client.newCall(request).execute()
            val responseText = response.body?.string() ?: ""

            if (!response.isSuccessful || responseText.isBlank()) {
                return@withContext UncompletedVideosResult(
                    status = "error",
                    rawResponse = responseText,
                    errorMessage = "HTTP ${response.code}"
                )
            }

            val jsonResponse = JSONObject(responseText)
            val status = jsonResponse.optString("status")
            val total = jsonResponse.optInt("total", 0)

            val videosList = mutableListOf<VideoItem>()
            val videosArray = jsonResponse.optJSONArray("videos") ?: JSONArray()
            for (i in 0 until videosArray.length()) {
                val vObj = videosArray.getJSONObject(i)
                videosList.add(
                    VideoItem(
                        id = vObj.optInt("id"),
                        videoId = vObj.optString("video_id"),
                        url = vObj.optString("url"),
                        targetViews = vObj.optInt("target_views"),
                        currentViews = vObj.optInt("current_views"),
                        status = vObj.optString("status"),
                        createdAt = vObj.optString("created_at")
                    )
                )
            }

            UncompletedVideosResult(
                status = status,
                total = total,
                videos = videosList,
                rawResponse = responseText
            )
        } catch (e: Exception) {
            UncompletedVideosResult(
                status = "error",
                rawResponse = e.stackTraceToString(),
                errorMessage = e.localizedMessage ?: "Không thể kết nối tới server"
            )
        }
    }

    suspend fun fetchFullScenarios(baseUrl: String, developerMode: Boolean = false): ScenarioListResult = withContext(Dispatchers.IO) {
        if (!developerMode) return@withContext ScenarioListResult(status = "error", errorMessage = "Chỉ chế độ Developer được tải toàn bộ kịch bản")
        try {
            val formattedBaseUrl = sanitizeUrl(baseUrl)
            val url = "$formattedBaseUrl/api/v1/scenario/list-full"

            val request = Request.Builder()
                .url(url)
                .get()
                .build()

            val response = client.newCall(request).execute()
            val responseText = response.body?.string() ?: ""

            if (!response.isSuccessful || responseText.isBlank()) {
                return@withContext ScenarioListResult(
                    status = "error",
                    rawResponse = responseText,
                    errorMessage = "HTTP ${response.code}"
                )
            }

            val jsonResponse = JSONObject(responseText)
            val status = jsonResponse.optString("status")

            val scenariosList = mutableListOf<ScenarioItem>()
            val dataArray = jsonResponse.optJSONArray("data") ?: JSONArray()
            for (i in 0 until dataArray.length()) {
                val itemObj = dataArray.getJSONObject(i)
                val id = itemObj.optString("id")
                val name = itemObj.optString("name")
                val updatedAt = itemObj.optString("updated_at")
                val docObj = itemObj.optJSONObject("document")
                val docStr = docObj?.toString() ?: ""

                scenariosList.add(
                    ScenarioItem(
                        id = id,
                        name = name,
                        document = docStr,
                        updatedAt = updatedAt
                    )
                )
            }

            ScenarioListResult(
                status = status,
                data = scenariosList,
                rawResponse = responseText
            )
        } catch (e: Exception) {
            ScenarioListResult(
                status = "error",
                rawResponse = e.stackTraceToString(),
                errorMessage = e.localizedMessage ?: "Lỗi kết nối server lấy danh sách kịch bản"
            )
        }
    }

    suspend fun fetch2FaToken(twoFaSecret: String): String = withContext(Dispatchers.Default) {
        try { Totp.generate(twoFaSecret) } catch (_: IllegalArgumentException) { "" }
    }

    private fun sanitizeUrl(url: String): String {
        var cleanUrl = url.trim()
        if (!cleanUrl.startsWith("http://") && !cleanUrl.startsWith("https://")) {
            cleanUrl = "http://$cleanUrl"
        }
        return cleanUrl.removeSuffix("/")
    }
}
