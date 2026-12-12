package com.example.xem_video

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.xem_video.network.AccountItem
import com.example.xem_video.network.DeviceRepository
import com.example.xem_video.network.DeviceSettings
import com.example.xem_video.service.AutoClickService
import com.example.xem_video.util.AppUtils
import com.example.xem_video.util.ScriptType
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import com.example.xem_video.network.ScenarioItem
import kotlinx.coroutines.launch

data class MainUiState(
    val isAccessibilityEnabled: Boolean = false,
    val serverConnectionStatus: ServerStatus = ServerStatus.DISCONNECTED,
    val serverIp: String = AppUtils.DEFAULT_SERVER_IP,
    val deviceId: String = "",
    val deviceName: String = "",
    val battery: Int = 85,
    val isRegisteredLocally: Boolean = false,
    val showRegistrationWebAlert: Boolean = false,
    val registrationMessage: String = "",
    val totalAccounts: Int = 0,
    val accounts: List<AccountItem> = emptyList(),
    val settings: DeviceSettings = DeviceSettings(),
    val installedTikTokApps: List<String> = emptyList(),
    val selectedTikTokApps: Set<String> = emptySet(),
    val isRunning: Boolean = false,
    val isLoadingNetwork: Boolean = false,
    val logs: List<String> = emptyList(),
    val showLogsSheet: Boolean = false,
    val serverResponseLoggingEnabled: Boolean = false,
    val showServerIpDialog: Boolean = false,
    val isDevModeUnlocked: Boolean = false,
    val selectedScript: ScriptType = ScriptType.DEFAULT,
    val surfFeedDurationSeconds: Int = 300,
    val dynamicScenarios: List<ScenarioItem> = emptyList(),
    val selectedScenarioId: String = "",
    val assignedScenarioName: String = "Chưa có kịch bản được chọn trên web"
)

enum class ServerStatus(val label: String) {
    CONNECTED("Đã kết nối"),
    CONNECTING("Đang kết nối..."),
    DISCONNECTED("Chưa kết nối")
}

class MainViewModel : ViewModel() {

    private val repository = DeviceRepository()
    private val _uiState = MutableStateFlow(MainUiState())
    val uiState: StateFlow<MainUiState> = _uiState.asStateFlow()

    init {
        viewModelScope.launch {
            AutoClickService.isServiceConnected.collect { connected ->
                _uiState.value = _uiState.value.copy(isAccessibilityEnabled = connected)
            }
        }
        // Observe AutoClickService logs & running status
        viewModelScope.launch {
            AutoClickService.logs.collect { newLogs ->
                _uiState.value = _uiState.value.copy(logs = newLogs)
            }
        }

        viewModelScope.launch {
            AutoClickService.isRunning.collect { running ->
                _uiState.value = _uiState.value.copy(isRunning = running)
            }
        }
    }

    fun initSystemAndServer(context: Context) {
        val isAccEnabled = AutoClickService.isServiceConnected.value
        val deviceId = AppUtils.getDeviceId(context)
        val deviceName = AppUtils.getDeviceName()
        val battery = AppUtils.getBatteryPercentage(context)
        val tiktokApps = AppUtils.getInstalledTikTokApps(context)
        var savedSelectedApps = AppUtils.getSelectedTikTokApps(context)
        val savedServerIp = AppUtils.getServerIp(context)
        val isRegistered = AppUtils.isDeviceRegisteredLocally(context)
        val isDevUnlocked = AppUtils.isDevModeUnlocked(context)
        val savedScript = if (isDevUnlocked) AppUtils.getSelectedScriptType(context) else ScriptType.DEFAULT
        val surfFeedDuration = AppUtils.getSurfFeedDurationSeconds(context)

        if (savedSelectedApps.isEmpty() && tiktokApps.isNotEmpty()) {
            savedSelectedApps = tiktokApps.map { AppUtils.extractPackageName(it) }.toSet()
            AppUtils.saveSelectedTikTokApps(context, savedSelectedApps)
        }

        val cachedScenarios = if (isDevUnlocked) AppUtils.getCachedScenarios(context) else emptyList()
        val savedScenarioId = if (isDevUnlocked) AppUtils.getSelectedScenarioId(context) else ""

        _uiState.value = _uiState.value.copy(
            isAccessibilityEnabled = isAccEnabled,
            deviceId = deviceId,
            deviceName = deviceName,
            battery = battery,
            installedTikTokApps = tiktokApps,
            selectedTikTokApps = savedSelectedApps,
            serverIp = savedServerIp,
            isRegisteredLocally = isRegistered,
            isDevModeUnlocked = isDevUnlocked,
            serverResponseLoggingEnabled = AppUtils.isServerResponseLoggingEnabled(context),
            selectedScript = savedScript,
            surfFeedDurationSeconds = surfFeedDuration,
            dynamicScenarios = if (isDevUnlocked) cachedScenarios else emptyList(),
            selectedScenarioId = if (isDevUnlocked) savedScenarioId else ""
        )

        if (!isRegistered) {
            registerDevice(context)
        } else {
            fetchDeviceConfig(context)
        }

        if (isDevUnlocked) {
            fetchScenariosList(context)
        }
    }

    fun toggleTikTokAppSelection(context: Context, packageName: String) {
        val currentSelected = _uiState.value.selectedTikTokApps.toMutableSet()
        if (currentSelected.contains(packageName)) {
            currentSelected.remove(packageName)
        } else {
            currentSelected.add(packageName)
        }
        AppUtils.saveSelectedTikTokApps(context, currentSelected)
        _uiState.value = _uiState.value.copy(selectedTikTokApps = currentSelected)
        AutoClickService.addLog("Cập nhật danh sách TikTok app chọn: ${currentSelected.size} app.")
    }

    fun registerDevice(context: Context) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(
                isLoadingNetwork = true,
                serverConnectionStatus = ServerStatus.CONNECTING
            )

            val currentState = _uiState.value
            AutoClickService.addLog("Đang gửi yêu cầu đăng ký thiết bị (${currentState.deviceId})...")

            val result = repository.registerDevice(
                baseUrl = currentState.serverIp,
                deviceId = currentState.deviceId,
                deviceName = currentState.deviceName,
                battery = currentState.battery
            )

            logServerResponse(context, "Register", result.rawResponse)

            if (result.status == "success" || result.isNew) {
                // First-time registration success
                AppUtils.setDeviceRegisteredLocally(context, true)
                _uiState.value = _uiState.value.copy(
                    isLoadingNetwork = false,
                    isRegisteredLocally = true,
                    showRegistrationWebAlert = true,
                    registrationMessage = "Đã đăng ký thành công! Vui lòng gắn tài khoản vào máy trên Web Dashboard.",
                    serverConnectionStatus = ServerStatus.CONNECTED
                )
                AutoClickService.addLog("Đăng ký thành công! Vui lòng gắn acc vào máy trên Web Dashboard.")
            } else if (result.status == "exist" || (!result.isNew && result.errorMessage == null)) {
                // Already registered in DB
                AppUtils.setDeviceRegisteredLocally(context, true)
                _uiState.value = _uiState.value.copy(
                    isLoadingNetwork = false,
                    isRegisteredLocally = true,
                    showRegistrationWebAlert = false,
                    registrationMessage = "Thiết bị đã tồn tại trong CSDL."
                )
                AutoClickService.addLog("Thiết bị đã tồn tại trong CSDL. Tự động lấy cấu hình...")
                fetchDeviceConfig(context)
            } else {
                // Connection or Registration Error
                _uiState.value = _uiState.value.copy(
                    isLoadingNetwork = false,
                    serverConnectionStatus = ServerStatus.DISCONNECTED,
                    registrationMessage = result.errorMessage ?: "Lỗi đăng ký thiết bị"
                )
                AutoClickService.addLog("Lỗi đăng ký thiết bị: ${result.errorMessage ?: result.message}")
            }
        }
    }

    fun fetchDeviceConfig(context: Context) {
        viewModelScope.launch {
            // Chỉ xóa danh sách tài khoản và cấu hình kịch bản cũ, GIỮ NGUYÊN BẢNG LOGS
            _uiState.value = _uiState.value.copy(
                accounts = emptyList(),
                totalAccounts = 0,
                settings = DeviceSettings(),
                isLoadingNetwork = true,
                serverConnectionStatus = ServerStatus.CONNECTING
            )
            AutoClickService.addLog("▶ Đã xóa dữ liệu tài khoản & cấu hình cũ (Logs giữ nguyên). Đang tải dữ liệu mới...")

            val currentState = _uiState.value

            val result = repository.getDeviceConfig(
                baseUrl = currentState.serverIp,
                deviceId = currentState.deviceId
            )

            logServerResponse(context, "Get-Config", result.rawResponse)

            val errorText = result.errorMessage ?: ""
            val isDeviceNotFoundInDb = result.rawResponse.contains("Không tìm thấy thiết bị", ignoreCase = true) ||
                    errorText.contains("Không tìm thấy thiết bị", ignoreCase = true) ||
                    (errorText.contains("device_id", ignoreCase = true) && errorText.contains("CSDL", ignoreCase = true))

            if (isDeviceNotFoundInDb) {
                AutoClickService.addLog("⚠️ CSDL Server không tìm thấy thiết bị (${currentState.deviceId}). Tự động Đăng ký lại với Server...")
                AppUtils.setDeviceRegisteredLocally(context, false)
                _uiState.value = _uiState.value.copy(
                    isRegisteredLocally = false,
                    serverConnectionStatus = ServerStatus.DISCONNECTED
                )
                registerDevice(context)
                return@launch
            }

            if (result.status == "success") {
                _uiState.value = _uiState.value.copy(
                    isLoadingNetwork = false,
                    serverConnectionStatus = ServerStatus.CONNECTED,
                    totalAccounts = result.totalAccounts,
                    accounts = result.accounts,
                    settings = result.settings,
                    assignedScenarioName = if (result.scenario.isAssigned) result.scenario.name else "Chưa có kịch bản được chọn trên web",
                    showRegistrationWebAlert = false
                )
                AutoClickService.addLog("Lấy cấu hình mới thành công! Tổng số acc nhận được: ${result.totalAccounts}")
            } else {
                _uiState.value = _uiState.value.copy(
                    isLoadingNetwork = false,
                    serverConnectionStatus = ServerStatus.DISCONNECTED
                )
                AutoClickService.addLog("Không thể lấy cấu hình: ${result.errorMessage ?: "Lỗi không xác định"}")
            }
        }
    }

    fun saveServerIp(context: Context, newIp: String) {
        if (newIp.isNotBlank()) {
            AppUtils.saveServerIp(context, newIp)
            _uiState.value = _uiState.value.copy(
                serverIp = newIp,
                showServerIpDialog = false
            )
            AutoClickService.addLog("Cập nhật Server IP: $newIp")
            initSystemAndServer(context)
        }
    }

    fun startAutoClick(context: Context) {
        val isAccEnabled = AppUtils.isAccessibilityServiceEnabled(context, AutoClickService::class.java)
        if (!isAccEnabled) {
            AutoClickService.addLog("Cảnh báo: Cần bật Accessibility Service để bắt đầu!")
            AppUtils.openAccessibilitySettings(context)
            return
        }

        AutoClickService.startScript()
    }

    fun stopAutoClick() {
        AutoClickService.stopScript("UI Stop Button clicked in MainScreen")
    }

    fun toggleLogsSheet(show: Boolean) {
        _uiState.value = _uiState.value.copy(showLogsSheet = show)
    }

    fun toggleServerIpDialog(show: Boolean) {
        _uiState.value = _uiState.value.copy(showServerIpDialog = show)
    }

    fun clearLogs() {
        AutoClickService.clearLogs()
    }

    fun setServerResponseLogging(context: Context, enabled: Boolean) {
        AppUtils.setServerResponseLoggingEnabled(context, enabled)
        _uiState.value = _uiState.value.copy(serverResponseLoggingEnabled = enabled)
        if (!enabled) AutoClickService.removeServerResponseLogs()
    }

    private fun logServerResponse(context: Context, operation: String, response: String) {
        if (!AppUtils.isDevModeUnlocked(context) || !AppUtils.isServerResponseLoggingEnabled(context) || response.isBlank()) return
        val safe = com.example.xem_video.engine.ScenarioLogRedactor.mask(response, mapOf("response" to response))
        val preview = if (safe.length > 8000) safe.take(8000) + " … [đã rút gọn]" else safe
        AutoClickService.addLog("Response Server [$operation]: $preview")
    }

    fun fetchScenariosList(context: Context) {
        if (!_uiState.value.isDevModeUnlocked || !AppUtils.isDevModeUnlocked(context)) return
        viewModelScope.launch {
            if (!AppUtils.isDevModeUnlocked(context)) return@launch
            val currentState = _uiState.value
            val cachedList = AppUtils.getCachedScenarios(context)
            if (cachedList.isNotEmpty()) {
                _uiState.value = _uiState.value.copy(dynamicScenarios = cachedList)
            }

            AutoClickService.addLog("▶ Đang tải toàn bộ danh sách kịch bản từ Server (/api/v1/scenario/list-full)...")
            val result = repository.fetchFullScenarios(currentState.serverIp, developerMode = true)
            if (!AppUtils.isDevModeUnlocked(context)) return@launch

            logServerResponse(context, "List-Full", result.rawResponse)

            if (result.status == "success") {
                AppUtils.saveCachedScenarios(context, result.data)
                _uiState.value = _uiState.value.copy(dynamicScenarios = result.data)
                AutoClickService.addLog("✅ Đã tải & lưu offline ${result.data.size} kịch bản từ Server!")
            } else if (cachedList.isNotEmpty()) {
                AutoClickService.addLog("ℹ️ Sử dụng ${cachedList.size} kịch bản đã lưu offline trên máy.")
            } else {
                AutoClickService.addLog("⚠️ Không thể tải danh sách kịch bản từ Server: ${result.errorMessage ?: "Lỗi không xác định"}")
            }
        }
    }

    fun setDevModeUnlocked(context: Context, unlocked: Boolean) {
        if (_uiState.value.isDevModeUnlocked == unlocked) return
        if (AutoClickService.isRunning.value) AutoClickService.instance?.stopScriptExecution("Đổi chế độ chạy; bấm Bắt đầu để chạy theo chế độ mới")
        AppUtils.setDevModeUnlocked(context, unlocked)
        val scriptToUse = if (unlocked) AppUtils.getSelectedScriptType(context) else ScriptType.DEFAULT
        _uiState.value = _uiState.value.copy(
            isDevModeUnlocked = unlocked,
            selectedScript = scriptToUse,
            dynamicScenarios = if (unlocked) AppUtils.getCachedScenarios(context) else emptyList(),
            selectedScenarioId = if (unlocked) AppUtils.getSelectedScenarioId(context) else ""
        )
        AutoClickService.addLog("Chế độ Dev Mode: ${if (unlocked) "Đã BẬT" else "Đã TẮT"}")

        if (unlocked) {
            fetchScenariosList(context)
        } else {
            fetchDeviceConfig(context)
        }
    }

    fun saveSurfFeedDuration(context: Context, durationSec: Int) {
        val validSec = durationSec.coerceAtLeast(1)
        AppUtils.saveSurfFeedDurationSeconds(context, validSec)
        _uiState.value = _uiState.value.copy(surfFeedDurationSeconds = validSec)
        AutoClickService.addLog("Cập nhật thời gian lướt Feed: ${validSec}s")
    }

    fun selectScript(context: Context, scriptType: ScriptType) {
        if (!_uiState.value.isDevModeUnlocked) return

        AppUtils.saveSelectedScriptType(context, scriptType)
        _uiState.value = _uiState.value.copy(selectedScript = scriptType)
        AutoClickService.addLog("Đã chọn kịch bản: ${scriptType.displayName}")

        if (AutoClickService.isRunning.value) {
            AutoClickService.instance?.switchScript(scriptType)
        }
    }

    fun selectDynamicScenario(context: Context, scenarioId: String) {
        if (!_uiState.value.isDevModeUnlocked) return

        AppUtils.saveSelectedScenarioId(context, scenarioId)
        _uiState.value = _uiState.value.copy(selectedScenarioId = scenarioId)
        val matched = _uiState.value.dynamicScenarios.find { it.id == scenarioId }
        AutoClickService.addLog("Đã chọn kịch bản động Server: ${matched?.name ?: scenarioId}")

        if (AutoClickService.isRunning.value) {
            AutoClickService.instance?.switchScript(ScriptType.DEFAULT)
        }
    }
}
