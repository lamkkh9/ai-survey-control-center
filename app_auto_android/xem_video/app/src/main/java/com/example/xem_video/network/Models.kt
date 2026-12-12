package com.example.xem_video.network

data class AccountItem(
    val id: Int = 0,
    val username: String = "",
    val password: String = "",
    val twoFa: String = "",
    val status: String = "LIVE"
)

data class DeviceSettings(
    val openLinkDelay: Int = 5,
    val videoLoadDelay: Int = 3,
    val watchTimeMin: Int = 15,
    val watchTimeMax: Int = 30,
    val viewsBeforeRest: Int = 10,
    val restTimeMinutes: Int = 5,
    val maxViewsPerVideo: Int = 1000,
    val defaultScenarioId: Int = -1
)

data class DeviceInfo(
    val id: Int = 0,
    val deviceId: String = "",
    val deviceName: String = "",
    val status: String = "",
    val battery: Int = 0,
    val scenarioId: String? = null
)

data class DeviceScenario(
    val isAssigned: Boolean = false,
    val id: String = "-1",
    val name: String = "Kịch bản mặc định của App",
    val document: String? = null,
    val updatedAt: String? = null,
    val useAppDefault: Boolean = true
)

data class DeviceConfigResult(
    val status: String = "",
    val totalAccounts: Int = 0,
    val accounts: List<AccountItem> = emptyList(),
    val settings: DeviceSettings = DeviceSettings(),
    val deviceInfo: DeviceInfo = DeviceInfo(),
    val scenario: DeviceScenario = DeviceScenario(),
    val rawResponse: String = "",
    val errorMessage: String? = null
)

data class RegisterDeviceResult(
    val status: String = "",
    val message: String = "",
    val isNew: Boolean = false,
    val rawResponse: String = "",
    val errorMessage: String? = null
)

data class VideoItem(
    val id: Int = 0,
    val videoId: String = "",
    val url: String = "",
    val targetViews: Int = 0,
    val currentViews: Int = 0,
    val status: String = "",
    val createdAt: String = ""
)

data class UncompletedVideosResult(
    val status: String = "",
    val total: Int = 0,
    val videos: List<VideoItem> = emptyList(),
    val rawResponse: String = "",
    val errorMessage: String? = null
)

data class UpdateAccountStatusResult(
    val status: String = "",
    val message: String = "",
    val rawResponse: String = ""
)

data class BatchVideoItem(
    val videoId: String = "",
    val url: String = "",
    val currentViews: Int = 0,
    val targetViews: Int = 0,
    val progressPercent: Double = 0.0,
    val status: String = "",
    val message: String? = null
)

data class BatchStatusResult(
    val status: String = "",
    val totalRequested: Int = 0,
    val data: List<BatchVideoItem> = emptyList(),
    val message: String? = null,
    val rawResponse: String = ""
)

data class ScenarioItem(
    val id: String = "",
    val name: String = "",
    val document: String = "",
    val updatedAt: String = ""
)

data class ScenarioListResult(
    val status: String = "",
    val data: List<ScenarioItem> = emptyList(),
    val rawResponse: String = "",
    val errorMessage: String? = null
)
