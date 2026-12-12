package com.example.xem_video.service

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.Rect
import android.net.Uri
import android.os.Build
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.platform.ComposeView
import androidx.core.app.NotificationCompat
import androidx.lifecycle.setViewTreeLifecycleOwner
import androidx.lifecycle.setViewTreeViewModelStoreOwner
import androidx.savedstate.setViewTreeSavedStateRegistryOwner
import com.example.xem_video.MainActivity
import com.example.xem_video.R
import com.example.xem_video.engine.ScriptRunner
import com.example.xem_video.engine.ScenarioSystemVariables
import com.example.xem_video.network.AccountItem
import com.example.xem_video.network.DeviceRepository
import com.example.xem_video.network.DeviceSettings
import com.example.xem_video.network.ScenarioItem
import com.example.xem_video.ui.OverlayComposable
import com.example.xem_video.ui.OverlayState
import com.example.xem_video.util.AppUtils
import com.example.xem_video.util.ScriptType
import com.example.xem_video.util.ServiceLifecycleOwner
import com.example.xem_video.util.UiTexts
import com.example.xem_video.util.findAllButtons
import com.example.xem_video.util.findAllNodes
import com.example.xem_video.util.findClickableButtonByText
import com.example.xem_video.util.findEditTextByHintOrText
import com.example.xem_video.util.findFirstEditText
import com.example.xem_video.util.findNodeByContentDescContaining
import com.example.xem_video.util.findNodeByContentDescExact
import com.example.xem_video.util.findNodeByText
import com.example.xem_video.util.findNodeByTextContaining
import com.example.xem_video.util.findTextViewByTextExact
import com.example.xem_video.util.getHumanRandomNodeClickPoint
import com.example.xem_video.util.getRandomClickPointInBounds
import com.example.xem_video.util.setNodeText
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.isActive
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class AccountCheckResult(
    val isLoggedIn: Boolean,
    val loggedInUsernames: List<String> = emptyList(),
    val canAddMore: Boolean = false
)

class AutoClickService : AccessibilityService() {

    private val serviceScope = CoroutineScope(Dispatchers.Default + SupervisorJob())
    private var scriptJob: Job? = null
    private var commandJob: Job? = null
    @Volatile var manualControl = false
        private set
    private var inputJob: Job? = null
    private val pauseGate = com.example.xem_video.engine.ScriptPauseGate()
    private var pauseNotified = false
    private var statusBeforePause = ""
    private var remoteRunId: String? = null
    private val runClient = com.example.xem_video.network.ScenarioRunClient()
    private val repository = DeviceRepository()
    private val monitorClient = com.example.xem_video.network.RemoteMonitorClient()

    private var windowManager: WindowManager? = null
    private var overlayView: View? = null
    private var serviceLifecycleOwner: ServiceLifecycleOwner? = null

    private val _overlayState = MutableStateFlow(OverlayState(isMinimized = true))

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
        _isServiceConnected.value = true
        startForegroundNotification()
        addLog("Dịch vụ Accessibility đã kết nối thành công.")
        inputJob?.cancel()
        inputJob = serviceScope.launch { com.example.xem_video.network.RemoteInputController(this@AutoClickService).run() }
        commandJob?.cancel()
        commandJob = serviceScope.launch {
            while(kotlinx.coroutines.currentCoroutineContext().isActive) {
                try {
                    val preferences=getSharedPreferences("run-report",MODE_PRIVATE)
                    preferences.getString("pending",null)?.let {
                        val ack=org.json.JSONObject(it)
                        runClient.report(ack.getString("base"),ack.getString("id"),ack.getString("device"),ack.getString("status"),ack.getString("message"))
                        preferences.edit().remove("pending").apply()
                    }
                    val base=AppUtils.getServerIp(this@AutoClickService)
                    val device=AppUtils.getDeviceId(this@AutoClickService)
                    try { monitorClient.poll(this@AutoClickService) }
                    catch (_: Exception) { /* A server without monitoring must still run scenarios. */ }
                    val activeId=remoteRunId
                    if(activeId!=null && runClient.heartbeat(base,activeId,device)=="CANCELLED") stopScriptExecution("Web đã hủy lượt chạy")
                    if(!manualControl && !_isRunning.value && remoteRunId==null && !AppUtils.isDevModeUnlocked(this@AutoClickService)) {
                        val request=runClient.next(base,device)
                        if(request!=null) startRemoteRun(base,device,request)
                    }
                } catch(e: CancellationException) { throw e
                } catch(_: Exception) { /* Retry next poll; never claim a run offline. */ }
                delay(3000)
            }
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Auto Click Service Channel",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Kênh thông báo duy trì dịch vụ Auto Click"
            }
            val notificationManager = getSystemService(NotificationManager::class.java)
            notificationManager?.createNotificationChannel(channel)
        }
    }

    private fun startForegroundNotification() {
        createNotificationChannel()
        val notificationIntent = Intent(this, MainActivity::class.java)
        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            notificationIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val notificationBuilder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Dịch vụ Auto Click đang chạy")
            .setContentText("Dịch vụ tự động hóa đang hoạt động ngầm...")
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentIntent(pendingIntent)
            .setOngoing(true)

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                    startForeground(
                        NOTIFICATION_ID,
                        notificationBuilder.build(),
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
                    )
                } else {
                    startForeground(
                        NOTIFICATION_ID,
                        notificationBuilder.build(),
                        0
                    )
                }
            } else {
                startForeground(NOTIFICATION_ID, notificationBuilder.build())
            }
            addLog("✔ Đã kích hoạt Foreground Service duy trì chạy ngầm.")
        } catch (e: Exception) {
            addLog("⚠️ Cảnh báo khởi chạy Foreground Service: ${e.localizedMessage}")
        }
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        // Event processing if needed
    }

    override fun onInterrupt() {
        commandJob?.cancel()
        addLog("Dịch vụ Accessibility bị gián đoạn.")
        _isServiceConnected.value = false
        stopScriptExecution("AccessibilityService onInterrupt")
    }

    override fun onUnbind(intent: Intent?): Boolean {
        commandJob?.cancel()
        _isServiceConnected.value = false
        instance = null
        addLog("Dịch vụ Accessibility đã ngắt kết nối.")
        stopScriptExecution("AccessibilityService onUnbind")
        return super.onUnbind(intent)
    }

    override fun onDestroy() {
        super.onDestroy()
        _isServiceConnected.value = false
        instance = null
        stopScriptExecution("AccessibilityService onDestroy")
        serviceScope.cancel()
    }

    fun switchScript(newScript: ScriptType) {
        if (manualControl) { addLog("Tắt điều khiển tay trước khi đổi kịch bản"); return }
        if (!AppUtils.isDevModeUnlocked(this)) return
        if(remoteRunId!=null) { addLog("Dừng lượt chạy web và chờ báo kết quả trước khi chuyển kịch bản."); return }
        AppUtils.saveSelectedScriptType(this, newScript)
        addLog("==================================================")
        addLog("🔄 CHUYỂN ĐỔI KỊCH BẢN SANG: ${newScript.displayName} ◀◀")

        if (!_isRunning.value) {
            _overlayState.value = _overlayState.value.copy(
                currentScript = newScript
            )
            return
        }

        scriptJob?.cancel()
        scriptJob = serviceScope.launch {
            try {
                executeScript(newScript)
            } catch (e: CancellationException) {
                addLog("ℹ️ Kịch bản trước đó đã dừng để chuyển sang: ${newScript.displayName}.")
            } catch (e: Throwable) {
                addLog("❌ LỖI HỆ THỐNG KỊCH BẢN: ${e.localizedMessage}")
                stopScriptExecution("Lỗi khởi chạy kịch bản")
            }
        }
    }

    private suspend fun executeScript(selectedScript: ScriptType) {
        val isDevUnlocked = AppUtils.isDevModeUnlocked(this@AutoClickService)
        if (!isDevUnlocked) {
            runDefaultScript()
            return
        }
        val selectedScenarioId = AppUtils.getSelectedScenarioId(this@AutoClickService)

        _overlayState.value = _overlayState.value.copy(
            currentScript = selectedScript,
            isDevModeUnlocked = isDevUnlocked
        )

        if (isDevUnlocked && selectedScenarioId.isNotBlank()) {
            val cachedScenarios = AppUtils.getCachedScenarios(this@AutoClickService)
            val matchedScenario = cachedScenarios.find { it.id == selectedScenarioId }
            if (matchedScenario != null && matchedScenario.document.isNotBlank()) {
                runDynamicFlowScenario(matchedScenario)
                return
            }
            throw IllegalStateException("Kịch bản Developer đã chọn không có trong danh sách; tải lại và chọn lại")
        }

        addLog("==================================================")
        addLog("▶▶ BẮT ĐẦU CHẠY: ${selectedScript.displayName} ◀◀")

        updateOverlay(
            runningPackage = "Đang khởi tạo...",
            runningLinksInfo = "0/0",
            statusText = "Khởi chạy ${selectedScript.displayName}...",
            currentScript = selectedScript
        )

        when (selectedScript) {
            ScriptType.DEFAULT -> runDefaultScript()
            ScriptType.SURF_FEED -> runSurfFeedScript()
            ScriptType.CLEAN_RAM -> runCleanRamScript()
            ScriptType.CHECK_ACCOUNTS -> runCheckAccountsScript()
        }
    }

    private suspend fun runDynamicFlowScenario(scenario: ScenarioItem): Boolean {
        addLog("==================================================")
        addLog("▶▶ BẮT ĐẦU CHẠY KỊCH BẢN ĐỘNG SERVER: '${scenario.name}' (ID: ${scenario.id}) ◀◀")

        val serverIp = AppUtils.getServerIp(this@AutoClickService)
        val deviceId = AppUtils.getDeviceId(this@AutoClickService)
        val selectedApps = AppUtils.getSelectedTikTokApps(this@AutoClickService).toList()

        addLog("📋 Đang lấy cấu hình tài khoản & thiết bị từ Server ($serverIp)...")
        val configResult = repository.getDeviceConfig(serverIp, deviceId)
        check(configResult.status == "success") { configResult.errorMessage ?: "Không lấy được cấu hình thiết bị" }
        val accounts = configResult.accounts

        val flowDoc = ScriptRunner.parseJson(scenario.document)
        addLog("📋 Đã parse kịch bản '${scenario.name}': ${flowDoc.nodes.size} nodes, ${flowDoc.edges.size} edges.")

        if (flowDoc.nodes.isEmpty()) {
            addLog("❌ Lỗi kịch bản '${scenario.name}': Dữ liệu kịch bản JSON rỗng hoặc không đúng định dạng!")
            scriptDelay(3000)
            if (remoteRunId == null) stopScriptExecution("Empty dynamic scenario")
            return false
        }

        try {
            val runner = ScriptRunner(this@AutoClickService, flowDoc, pauseGate)

            // Always bind actual device data, even if the document omits or never uses it.
            val systemVariables = ScenarioSystemVariables.build(
                selectedApps, accounts, serverIp, deviceId, AppUtils.getDeviceName(),
                AppUtils.getBatteryPercentage(this@AutoClickService), configResult.settings
            )
            runner.context.variables.putAll(systemVariables)
            com.example.xem_video.engine.LiveDiagnostics.remember(systemVariables)
            runner.context.declaredVariables.addAll(systemVariables.keys)
            addLog("Đã nạp biến mặc định: ${selectedApps.size} app đã chọn, ${accounts.size} tài khoản và các settings server (kèm biến thời gian ms).")

            val outcome = runner.runScript(
                onLog = { logMsg -> addLog(logMsg) },
                onStep = { node, stepIdx, totalNodes -> updateOverlay(statusText = "Bước " + stepIdx + ": " + node.type) }
            )

            check(outcome.success) { outcome.error ?: "Kịch bản thất bại" }

            if (_isRunning.value) {
                addLog("🎉 ĐÃ HOÀN THÀNH KỊCH BẢN ĐỘNG SERVER: '${scenario.name}'.")
                scriptDelay(3000)
                if (remoteRunId == null) stopScriptExecution("Dynamic flow scenario completed successfully")
            }
            return true
        } catch (e: CancellationException) { throw e
        } catch (e: Exception) {
            addLog("❌ Lỗi thực thi kịch bản động '${scenario.name}': ${e.localizedMessage}")
            updateOverlay(
                runningPackage = scenario.name,
                runningLinksInfo = "Lỗi",
                statusText = "❌ Lỗi: ${e.localizedMessage}"
            )
            scriptDelay(3000)
            if (remoteRunId == null) stopScriptExecution("Dynamic scenario execution error")
            return false
        }
    }

    @Synchronized
    private fun startRemoteRun(base: String, device: String, request: org.json.JSONObject) {
        if(!_isRunning.compareAndSet(false,true)) return
        val id=request.getString("id")
        remoteRunId=id
        serviceScope.launch(Dispatchers.Main) { showOverlay() }
        scriptJob=serviceScope.launch {
            var status="FAILED"
            var message="Lượt chạy chưa hoàn thành"
            try {
                if (manualControl) throw CancellationException("Web đang điều khiển tay")
                check(!AppUtils.isDevModeUnlocked(this@AutoClickService)) { "Developer đang bật; không chạy kịch bản từ hàng chờ web" }
                val assigned = repository.getDeviceConfig(base, device)
                check(assigned.status == "success" && assigned.scenario.isAssigned && assigned.scenario.id == request.getString("scenario_id")) {
                    "Kịch bản trong hàng chờ không còn là kịch bản web chọn cho máy"
                }
                val ok=runDynamicFlowScenario(ScenarioItem(request.getString("scenario_id"),request.getString("name"),request.getJSONObject("document").toString()))
                status=if(ok) "SUCCEEDED" else "FAILED"
                message=if(ok) "Đã hoàn thành toàn bộ luồng" else "Kịch bản thất bại; xem log trên app"
            } catch(e: CancellationException) { status="CANCELLED"; message="Kịch bản bị dừng"
            } catch(e: Exception) { message=e.message ?: "Lỗi khởi chạy"
            } finally {
                kotlinx.coroutines.withContext(kotlinx.coroutines.NonCancellable) {
                    try { runClient.report(base,id,device,status,message) }
                    catch(_: Exception) {
                        // Keep a durable acknowledgement for network recovery, without rerunning actions.
                        getSharedPreferences("run-report",MODE_PRIVATE).edit().putString("pending",
                            org.json.JSONObject().put("base",base).put("id",id).put("device",device).put("status",status).put("message",message).toString()).apply()
                    }
                    _isRunning.value=false
                    remoteRunId=null
                    kotlinx.coroutines.withContext(Dispatchers.Main) { removeOverlay() }
                }
            }
        }
    }

    @Synchronized
    fun startScriptExecution() {
        if (manualControl) { addLog("Tắt điều khiển tay trên web trước khi chạy kịch bản"); return }
        if(remoteRunId!=null) { addLog("Đang báo kết quả lượt chạy web; vui lòng chờ."); return }
        if (!_isRunning.compareAndSet(expect = false, update = true)) return
        val isDevUnlocked = AppUtils.isDevModeUnlocked(this@AutoClickService)
        val selectedScript = if (isDevUnlocked) AppUtils.getSelectedScriptType(this@AutoClickService) else ScriptType.DEFAULT

        _overlayState.value = OverlayState(
            isMinimized = true,
            currentScript = selectedScript,
            isDevModeUnlocked = isDevUnlocked
        )
        startForegroundNotification()
        addLog("Bắt đầu chạy kịch bản auto click (${selectedScript.displayName})...")

        // Display floating overlay window
        serviceScope.launch(Dispatchers.Main) {
            showOverlay()
        }

        scriptJob = serviceScope.launch {
            try {
                executeScript(selectedScript)
            } catch (e: CancellationException) {
                addLog("ℹ️ Kịch bản đã hủy do yêu cầu dừng (CancellationException).")
                throw e
            } catch (e: Throwable) {
                addLog("❌ LỖI HỆ THỐNG KỊCH BẢN: ${e.localizedMessage}")
                stopScriptExecution("Lỗi khởi chạy kịch bản")
            }
        }
    }

    private suspend fun runDefaultScript() {
        val serverIp = AppUtils.getServerIp(this@AutoClickService)
        val deviceId = AppUtils.getDeviceId(this@AutoClickService)

        updateOverlay(
            runningPackage = "Đang kiểm tra...",
            runningLinksInfo = "0/0",
            statusText = "Đang kiểm tra danh sách app TikTok chọn..."
        )

        // Server-assigned documents run independently of TikTok selections.
        if (!AppUtils.isDevModeUnlocked(this@AutoClickService)) {
            val assigned = repository.getDeviceConfig(serverIp, deviceId)
            check(assigned.status == "success") { assigned.errorMessage ?: "Không tải được cấu hình" }
            check(assigned.scenario.isAssigned) { "Chưa chọn kịch bản cho máy trên web; không tự chạy kịch bản khác" }
            if(!assigned.scenario.useAppDefault) {
                runDynamicFlowScenario(ScenarioItem(assigned.scenario.id,assigned.scenario.name,
                    assigned.scenario.document ?: error("Thiếu document kịch bản")))
                return
            }
        }

        // Step 1: Check selected TikTok apps
        val selectedApps = AppUtils.getSelectedTikTokApps(this@AutoClickService).toList()
        if (selectedApps.isEmpty()) {
            addLog("⚠️ Chưa chọn app TikTok nào để chạy! Vui lòng tích chọn ít nhất 1 app trên màn hình chính. Dừng tool...")
            updateOverlay(
                runningPackage = "Không có app chọn",
                runningLinksInfo = "0 app",
                statusText = "⚠️ Chưa tích chọn app TikTok nào! Dừng tool..."
            )
            scriptDelay(3000)
            stopScriptExecution("Chưa tích chọn app TikTok nào")
            return
        }

        addLog("Đã chọn ${selectedApps.size} app TikTok để chạy: ${selectedApps.joinToString()}")

        // Fetch accounts and settings assigned to device
        var configResult = repository.getDeviceConfig(serverIp, deviceId)

        val errText = configResult.errorMessage ?: ""
        val isDeviceNotFound = configResult.rawResponse.contains("Không tìm thấy thiết bị", ignoreCase = true) ||
                errText.contains("Không tìm thấy thiết bị", ignoreCase = true) ||
                (errText.contains("device_id", ignoreCase = true) && errText.contains("CSDL", ignoreCase = true))

        if (isDeviceNotFound) {
            addLog("⚠️ CSDL Server chưa có thiết bị ($deviceId). Tự động gửi yêu cầu Đăng ký lại...")
            val deviceName = AppUtils.getDeviceName()
            val battery = AppUtils.getBatteryPercentage(this@AutoClickService)
            val regResult = repository.registerDevice(serverIp, deviceId, deviceName, battery)

            if (regResult.status == "success" || regResult.isNew || regResult.status == "exist") {
                AppUtils.setDeviceRegisteredLocally(this@AutoClickService, true)
                addLog("✅ Đã tự động đăng ký lại thiết bị thành công! Đang tải lại cấu hình...")
                configResult = repository.getDeviceConfig(serverIp, deviceId)
            } else {
                addLog("❌ Tự động đăng ký thất bại: ${regResult.errorMessage ?: regResult.message}")
            }
        }

        val allAccounts = configResult.accounts
        val settings = configResult.settings
        val scenario = configResult.scenario

        addLog("==================================================")
        addLog("📋 KỊCH BẢN TỪ SERVER: '${scenario.name}' [use_app_default = ${scenario.useAppDefault}]")
        if (!scenario.useAppDefault) {
            addLog("ℹ️ Phát hiện kịch bản quy trình tự động hóa động (Document ID: ${scenario.id}).")
        }
        addLog("📋 TỔNG SỐ TÀI KHOẢN TỪ SERVER: ${allAccounts.size} acc")

        // Filter ONLY accounts with status = "LIVE" or status.isBlank()
        val accounts = allAccounts.filter { acc ->
            acc.username.isNotBlank() && (acc.status.isBlank() || acc.status.equals("LIVE", ignoreCase = true))
        }

        addLog("🎯 DANH SÁCH TÀI KHOẢN TRẠNG THÁI 'LIVE' ĐƯỢC ĐƯA VÀO HÀNG CHỜ (${accounts.size}/${allAccounts.size}):")
        if (accounts.isNotEmpty()) {
            accounts.forEachIndexed { index, acc ->
                addLog("   🟢 ACC #${index + 1}: ${acc.username} [Status: ${acc.status.ifBlank { "LIVE" }}]")
            }
        } else {
            addLog("   ⚠️ KHÔNG CÓ tài khoản nào ở trạng thái 'LIVE'!")
        }

        val nonLiveAccounts = allAccounts.filter { acc ->
            acc.username.isNotBlank() && !acc.status.isBlank() && !acc.status.equals("LIVE", ignoreCase = true)
        }
        if (nonLiveAccounts.isNotEmpty()) {
            addLog("🚫 BỎ QUA ${nonLiveAccounts.size} tài khoản KHÔNG 'LIVE': ${nonLiveAccounts.joinToString { "${it.username} (${it.status})" }}")
        }
        addLog("==================================================")

        // Global set to track all accounts logged in across all apps to prevent duplicate logins
        val globallyLoggedInUsernames = mutableSetOf<String>()

        // Outer Loop: Cycle through each selected TikTok app
        for (appPackage in selectedApps) {
            if (!_isRunning.value) break

            addLog("==================================================")
            addLog("▶▶▶ BẮT ĐẦU CHẠY APP TIKTOK: $appPackage ◀◀◀")

            // Quy trình kiểm tra login & Lấy danh sách tài khoản đã login
            val checkResult = checkAndHandleTikTokLogin(appPackage)

            var appLoginSuccess = checkResult.isLoggedIn
            var loggedInUsernames = checkResult.loggedInUsernames.toMutableList()
            var canAddMore = checkResult.canAddMore

            fun normalizeUsername(name: String): String =
                name.trim().removePrefix("@").removePrefix("#").lowercase()

            val serverNormalizedMap = accounts
                .filter { it.username.isNotBlank() }
                .associateBy { normalizeUsername(it.username) }

            if (accounts.isNotEmpty() && loggedInUsernames.isNotEmpty()) {
                val matchedUsernames = mutableListOf<String>()
                for (uiUser in loggedInUsernames) {
                    val norm = normalizeUsername(uiUser)
                    if (serverNormalizedMap.containsKey(norm)) {
                        matchedUsernames.add(uiUser)
                    } else {
                        addLog("⚠️ Tài khoản '$uiUser' trên app TikTok KHÔNG CÓ trong danh sách tài khoản Server giao. Bỏ qua!")
                    }
                }
                loggedInUsernames = matchedUsernames
                if (loggedInUsernames.isEmpty()) {
                    addLog("⚠️ Không có tài khoản nào trên app TikTok khớp với danh sách tài khoản Server!")
                    appLoginSuccess = false
                }
            }

            if (appLoginSuccess) {
                addLog("✅ App $appPackage ĐÃ ĐĂNG NHẬP SẴN TÀI KHOẢN HỢP LỆ! Tìm thấy ${loggedInUsernames.size} tài khoản trùng khớp Server.")
            } else {
                addLog("App $appPackage chưa login hoặc không có acc trùng Server -> Thử đăng nhập bằng tài khoản Server chưa được login...")
                if (accounts.isEmpty()) {
                    addLog("⚠️ Chưa có tài khoản nào được gắn cho máy trên Web Dashboard!")
                } else {
                    var rateLimitTriggered = false
                    val availableAccs = accounts.filter { it.username.isNotBlank() && !globallyLoggedInUsernames.contains(it.username) }

                    if (availableAccs.isEmpty()) {
                        addLog("⚠️ Tất cả các tài khoản trên Server đã được đăng nhập ở các app khác!")
                    } else {
                        for (acc in availableAccs) {
                            if (!_isRunning.value) break

                            for (attempt in 1..2) {
                                if (!_isRunning.value) break
                                addLog("▶ [User: ${acc.username}] Lần thử đăng nhập $attempt/2 trên app $appPackage...")

                                if (attempt > 1) {
                                    addLog("Xóa dữ liệu ứng dụng $appPackage để thử lại đăng nhập...")
                                    openAppInfoAndClearData(appPackage)

                                    val retryCheck = checkAndHandleTikTokLogin(appPackage)
                                    if (retryCheck.isLoggedIn) {
                                        appLoginSuccess = true
                                        loggedInUsernames = retryCheck.loggedInUsernames.toMutableList()
                                        canAddMore = retryCheck.canAddMore
                                        break
                                    }
                                }

                                val loginResultCode = performTikTokLogin(acc)
                                if (loginResultCode == 1) { // Login Success
                                    addLog("🎉 ĐĂNG NHẬP THÀNH CÔNG TÀI KHOẢN ${acc.username} trên app $appPackage!")
                                    globallyLoggedInUsernames.add(acc.username)
                                    appLoginSuccess = true
                                    break
                                } else if (loginResultCode == -1) { // Rate limit
                                    addLog("⚡ Bị chặn Rate Limit trên app $appPackage với user ${acc.username}!")
                                    addLog("👉 Tự động ĐÓNG APP $appPackage và CHUYỂN SANG APP TIKTOK KẾ TIẾP!")
                                    rateLimitTriggered = true
                                    break
                                } else {
                                    addLog("⚠️ Đăng nhập tài khoản ${acc.username} không thành công (hoặc Banned). Chuyển sang tài khoản Server tiếp theo trên app $appPackage...")
                                    break
                                }
                            }

                            if (appLoginSuccess || rateLimitTriggered) {
                                break
                            }
                        }
                    }
                }

                if (appLoginSuccess) {
                    addLog("==================================================")
                    addLog("▶▶ KIỂM TRA LẠI TRẠNG THÁI LOGIN VÀ LẤY DANH SÁCH ACC SAU KHI ĐĂNG NHẬP ◀◀")
                    val postLoginCheck = checkAndHandleTikTokLogin(appPackage)
                    if (postLoginCheck.isLoggedIn) {
                        val postMatched = postLoginCheck.loggedInUsernames.filter { uiUser ->
                            serverNormalizedMap.containsKey(normalizeUsername(uiUser))
                        }
                        loggedInUsernames = if (postMatched.isNotEmpty()) postMatched.toMutableList() else postLoginCheck.loggedInUsernames.toMutableList()
                        canAddMore = postLoginCheck.canAddMore
                    }
                }
            }

            if (!appLoginSuccess) {
                addLog("❌ Không thể đăng nhập trên app $appPackage. Chuyển sang app TikTok kế tiếp...")
                continue
            }
            globallyLoggedInUsernames.addAll(loggedInUsernames)

            val accountsToRun = if (loggedInUsernames.isNotEmpty()) {
                loggedInUsernames
            } else {
                accounts.map { it.username }.filter { it.isNotBlank() && !globallyLoggedInUsernames.contains(it) }
            }

            addLog("📌 Đã cố định danh sách tài khoản sẽ luân phiên đổi làm việc trên app $appPackage: ${accountsToRun.joinToString()}")

            // ROTATE THROUGH LOGGED-IN ACCOUNTS FLEXIBLY (1-3 VIDEOS PER TURN)
            var overallRound = 1
            var appHasActiveVideos = true

            while (_isRunning.value && appHasActiveVideos && overallRound <= settings.viewsBeforeRest) {
                var totalVideosInRound = 0

                for (accIdx in accountsToRun.indices) {
                    if (!_isRunning.value) break

                    val currentUsername = accountsToRun[accIdx]
                    addLog("==================================================")
                    addLog("▶▶ [LUÂN PHIÊN VÒNG $overallRound - ACC ${accIdx + 1}/${accountsToRun.size}]: Chuyển sang User '$currentUsername' trên app $appPackage ◀◀")
                    addLog("📋 DANH SÁCH TÀI KHOẢN ĐÃ LOGIN TRÊN APP ($appPackage):")
                    accountsToRun.forEachIndexed { i, user ->
                        val activeMarker = if (user == currentUsername) " 👈 [ĐANG CHỌN]" else ""
                        addLog("   🔹 ACC #${i + 1}: $user$activeMarker")
                    }
                    addLog("==================================================")

                    val maxTurnVideos = if (accountsToRun.size > 1) (1..3).random() else settings.viewsBeforeRest
                    val watchedInTurn = executeWatchScriptForAccount(appPackage, currentUsername, serverIp, settings, maxVideosThisTurn = maxTurnVideos)
                    totalVideosInRound += watchedInTurn
                }

                if (totalVideosInRound == 0) {
                    addLog("📌 Tất cả tài khoản đã cày xong hoặc không còn video chưa hoàn thành trên app $appPackage.")
                    appHasActiveVideos = false
                } else {
                    overallRound++
                }
            }

            // ONLY AFTER FINISHING ALL ACCOUNTS IN THE FIXED LIST -> CHECK 'THÊM TÀI KHOẢN'
            var currentCanAdd = canAddMore
            while (_isRunning.value && currentCanAdd) {
                val unusedAccount = accounts.firstOrNull { acc ->
                    acc.username.isNotBlank() && !globallyLoggedInUsernames.contains(acc.username)
                }

                if (unusedAccount == null) {
                    addLog("📌 Tất cả tài khoản trong danh sách ban đầu đã hoàn thành & Không còn tài khoản nào trên Server chưa đăng nhập.")
                    break
                }

                addLog("==================================================")
                addLog("▶▶ ĐÃ HOÀN THÀNH TẤT CẢ ACC TRONG DANH SÁCH BAN ĐẦU -> XỬ LÝ 'THÊM TÀI KHOẢN' MỚI CHO $appPackage ◀◀")
                addLog("👉 Chọn tài khoản Server chưa trùng: '${unusedAccount.username}'")

                openAccountSwitcherPanel(appPackage)
                scriptDelay(3000)
                val addAccNode = waitForNode(timeoutMs = 10000L, pollIntervalMs = 500L) { root ->
                    findClickableButtonByText(root, UiTexts.THEM_TAI_KHOAN)
                        ?: findNodeByTextContaining(root, UiTexts.THEM_TAI_KHOAN)
                        ?: findClickableButtonByText(root, UiTexts.ADD_ACCOUNT)
                }

                if (addAccNode != null) {
                    val (cx, cy) = getHumanRandomNodeClickPoint(addAccNode)
                    addLog("👉 Click nút 'Thêm tài khoản' tại ($cx, $cy)...")
                    if (cx > 0 && cy > 0) {
                        performClick(cx, cy)
                    } else {
                        addAccNode.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                    }
                    scriptDelay(3000)

                    val loginResultCode = performTikTokLogin(unusedAccount)
                    globallyLoggedInUsernames.add(unusedAccount.username)

                    if (loginResultCode == 1) {
                        addLog("🎉 ĐĂNG NHẬP THÀNH CÔNG TÀI KHOẢN MỚI: ${unusedAccount.username} trên app $appPackage!")
                        addLog("==================================================")
                        addLog("▶▶ KIỂM TRA LẠI TRẠNG THÁI LOGIN VÀ LẤY DANH SÁCH ACC MỚI NHẤT BAO GỒM ACC VỪA DĂNG NHẬP ◀◀")

                        val postLoginCheck = checkAndHandleTikTokLogin(appPackage)
                        if (postLoginCheck.isLoggedIn && postLoginCheck.loggedInUsernames.isNotEmpty()) {
                            val postMatched = postLoginCheck.loggedInUsernames.filter { uiUser ->
                                serverNormalizedMap.containsKey(normalizeUsername(uiUser))
                            }
                            val updatedUsersList = if (postMatched.isNotEmpty()) postMatched else postLoginCheck.loggedInUsernames
                            addLog("📋 DANH SÁCH TÀI KHOẢN ĐÃ LOGIN CẬP NHẬT TRÊN APP $appPackage (${updatedUsersList.size} acc): ${updatedUsersList.joinToString()}")

                            for (newAccIdx in updatedUsersList.indices) {
                                if (!_isRunning.value) break
                                val newUsername = updatedUsersList[newAccIdx]
                                addLog("==================================================")
                                addLog("▶▶ [ACC MỚI CẬP NHẬT ${newAccIdx + 1}/${updatedUsersList.size}]: Chạy kịch bản cho User '$newUsername' trên app $appPackage ◀◀")
                                executeWatchScriptForAccount(appPackage, newUsername, serverIp, settings)
                            }
                            globallyLoggedInUsernames.addAll(updatedUsersList)
                            currentCanAdd = postLoginCheck.canAddMore
                        } else {
                            executeWatchScriptForAccount(appPackage, unusedAccount.username, serverIp, settings)
                        }
                    } else if (loginResultCode == -1) {
                        addLog("⚡ Bị chặn Rate Limit khi thêm tài khoản mới trên app $appPackage. Dừng thêm acc cho app này!")
                        break
                    } else {
                        addLog("⚠️ Đăng nhập tài khoản '${unusedAccount.username}' không thành công (hoặc Banned). Chuyển sang tài khoản Server chưa dùng tiếp theo trên app $appPackage...")
                    }
                } else {
                    addLog("⚠️ Không tìm thấy nút 'Thêm tài khoản' trên màn hình. Kết thúc thêm acc cho $appPackage.")
                    break
                }
            }
        }

        if (_isRunning.value) {
            updateOverlay(
                runningPackage = "Hoàn thành",
                runningLinksInfo = "Đã xong",
                statusText = "Tất cả app TikTok đã chạy xong!"
            )
            addLog("🎉 ĐÃ CHẠY XONG TẤT CẢ CÁC APP TIKTOK TRONG DANH SÁCH.")
            scriptDelay(3000)
            stopScriptExecution("Default script completed successfully")
        }
    }

    private suspend fun executeWatchScriptForAccount(
        appPackage: String,
        currentUsername: String,
        serverIp: String,
        settings: DeviceSettings,
        maxVideosThisTurn: Int = 2
    ): Int {
        // Step 4.1: Switch to account, close app & re-open, wait 30s popup check
        switchToAccountAndPrepare(appPackage, currentUsername)

        // Step 5: Fetch uncompleted videos & start work for THIS account
        addLog("Đang gọi API lấy danh sách video chưa hoàn thành ($serverIp)...")
        val videosResult = repository.getUncompletedVideos(serverIp)

        if (videosResult.videos.isEmpty()) {
            addLog("⚠️ Danh sách video trống cho user $currentUsername! Chuyển sang user tiếp theo...")
            return 0
        }

        val videos = videosResult.videos
        addLog("Tìm thấy ${videos.size} video chưa hoàn thành. Bắt đầu phiên xem tối đa $maxVideosThisTurn video cho user '$currentUsername'...")

        var watchedInThisTurn = 0
        val activeVideos = videos.toMutableList()

        for (i in activeVideos.indices) {
            if (!_isRunning.value) break
            if (watchedInThisTurn >= maxVideosThisTurn) {
                addLog("✔ User '$currentUsername' đã xem đủ $watchedInThisTurn video ở lượt này (giới hạn lượt: $maxVideosThisTurn). Nhường lượt cho tài khoản tiếp theo!")
                break
            }

            val video = activeVideos[i]
            val currentLinkInfo = "User: $currentUsername | Video ${i + 1}/${activeVideos.size} (Lượt này: ${watchedInThisTurn + 1}/$maxVideosThisTurn)"

            val rawId = video.videoId.ifBlank { video.url.trim().substringAfterLast("/").substringBefore("?") }
            val deeplinkUrl = "tiktok://aweme/detail/$rawId"

            // Wait open_link_delay BEFORE opening the video link!
            addLog("⏳ Chờ open_link_delay (${settings.openLinkDelay}s) trước khi mở link video...")
            updateOverlay(
                runningPackage = appPackage,
                runningLinksInfo = currentLinkInfo,
                statusText = "Chờ ${settings.openLinkDelay}s mở link..."
            )
            scriptDelay((settings.openLinkDelay * 1000).toLong())

            addLog("Mở video [${i + 1}/${activeVideos.size}]: Deeplink=$deeplinkUrl | Link gốc=${video.url}")

            updateOverlay(
                runningPackage = appPackage,
                runningLinksInfo = currentLinkInfo,
                statusText = "Đang mở Deeplink video..."
            )

            // Open link via Deeplink Intent
            try {
                val deeplinkIntent = Intent(Intent.ACTION_VIEW, Uri.parse(deeplinkUrl)).apply {
                    setPackage(appPackage)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                startActivity(deeplinkIntent)
                addLog("✔ Đã mở Deeplink thành công: $deeplinkUrl (Package: $appPackage)")
            } catch (e: Exception) {
                addLog("Lỗi mở Deeplink ($deeplinkUrl): ${e.localizedMessage}. Thử fallback mở HTTP URL...")
                try {
                    val fallbackIntent = Intent(Intent.ACTION_VIEW, Uri.parse(video.url)).apply {
                        setPackage(appPackage)
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    startActivity(fallbackIntent)
                } catch (fallbackEx: Exception) {
                    addLog("Lỗi mở HTTP URL fallback: ${fallbackEx.localizedMessage}")
                }
            }

            updateOverlay(
                runningPackage = appPackage,
                runningLinksInfo = currentLinkInfo,
                statusText = "Đang tải video..."
            )

            scriptDelay((settings.videoLoadDelay * 1000).toLong())

            // Calculate watch time
            val watchTime = when {
                settings.watchTimeMin == settings.watchTimeMax -> settings.watchTimeMin
                settings.watchTimeMin < settings.watchTimeMax -> (settings.watchTimeMin..settings.watchTimeMax).random()
                else -> settings.watchTimeMin
            }

            addLog("Đang xem video ID=$rawId trong $watchTime giây (User: $currentUsername)...")

            for (s in watchTime downTo 1) {
                if (!_isRunning.value) break
                updateOverlay(
                    runningPackage = appPackage,
                    runningLinksInfo = currentLinkInfo,
                    statusText = "Đang xem video... (Còn ${s}s)"
                )
                scriptDelay(1000)
            }

            watchedInThisTurn++
            addLog("✔ Hoàn thành 1 lượt xem video ID=$rawId cho user $currentUsername (Đã xem $watchedInThisTurn/$maxVideosThisTurn video lượt này)")

            // Check and click content-desc="Quay lại" if present after finishing video, or perform BACK key
            val postWatchRoot = rootInActiveWindow
            var backClicked = false
            if (postWatchRoot != null) {
                val quayLaiNode = findNodeByContentDescExact(postWatchRoot, UiTexts.QUAY_LAI)
                    ?: findNodeByContentDescContaining(postWatchRoot, UiTexts.QUAY_LAI)
                    ?: findNodeByContentDescContaining(postWatchRoot, "Back")
                    ?: findNodeByText(postWatchRoot, UiTexts.QUAY_LAI)
                    ?: findNodeByText(postWatchRoot, "Back")
                if (quayLaiNode != null) {
                    val (cx, cy) = getHumanRandomNodeClickPoint(quayLaiNode)
                    val rect = Rect().also { quayLaiNode.getBoundsInScreen(it) }
                    addLog("👉 PHÁT HIỆN nút Quay lại tại $rect. Click tại ($cx, $cy)...")
                    if (cx > 0 && cy > 0) {
                        performClick(cx, cy)
                        backClicked = true
                    } else {
                        backClicked = quayLaiNode.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                    }
                    scriptDelay(1000)
                }
            }

            if (!backClicked) {
                addLog("👉 Nút Quay lại không ăn hoặc không tìm thấy. Thực hiện phím BACK máy để quay lại...")
                performGlobalAction(GLOBAL_ACTION_BACK)
                scriptDelay(1000)
            }
        }

        addLog("▶ Đã hoàn thành $watchedInThisTurn lượt xem phiên này cho user '$currentUsername' trên app $appPackage.")
        return watchedInThisTurn
    }

    private suspend fun runSurfFeedScript() {
        val selectedApps = AppUtils.getSelectedTikTokApps(this@AutoClickService).toList()
        if (selectedApps.isEmpty()) {
            addLog("⚠️ Chưa chọn app TikTok nào để chạy! Dừng kịch bản...")
            updateOverlay(
                runningPackage = "Chưa chọn app",
                runningLinksInfo = "0 app",
                statusText = "⚠️ Chưa chọn app TikTok nào!"
            )
            scriptDelay(3000)
            stopScriptExecution("No app selected in SurfFeed script")
            return
        }

        val totalSurfSeconds = AppUtils.getSurfFeedDurationSeconds(this@AutoClickService)
        addLog("==================================================")
        addLog("▶▶ BẮT ĐẦU KỊCH BẢN LƯỚT FEED (DEV MODE): Tổng ${totalSurfSeconds}s mỗi app ◀◀")
        addLog("Đã chọn ${selectedApps.size} app TikTok: ${selectedApps.joinToString()}")

        for (appPackage in selectedApps) {
            if (!_isRunning.value) break

            addLog("==================================================")
            addLog("▶▶▶ CHẠY LƯỚT FEED APP TIKTOK: $appPackage (${totalSurfSeconds}s) ◀◀◀")

            closeAllBackgroundApps()

            addLog("Đang mở app TikTok ($appPackage)...")
            updateOverlay(
                runningPackage = appPackage,
                runningLinksInfo = "Lướt feed ( ${totalSurfSeconds}s / ${totalSurfSeconds}s )",
                statusText = "Đang mở ứng dụng $appPackage..."
            )

            try {
                val launchIntent = packageManager.getLaunchIntentForPackage(appPackage)
                if (launchIntent != null) {
                    startActivity(launchIntent)
                    addLog("✔ Đã mở app $appPackage. Chờ 30s cho ứng dụng khởi động...")
                }
            } catch (e: Exception) {
                addLog("Lỗi mở app $appPackage: ${e.localizedMessage}")
            }

            for (s in 30 downTo 1) {
                if (!_isRunning.value) break
                sweepAndClearPopups(timeoutSeconds = 1)
                updateOverlay(
                    runningPackage = appPackage,
                    runningLinksInfo = "Lướt feed ( ${totalSurfSeconds}s / ${totalSurfSeconds}s )",
                    statusText = "Chờ app $appPackage load (${s}s)..."
                )
                scriptDelay(1000)
            }

            sweepAndClearPopups(timeoutSeconds = 3)

            val startTime = System.currentTimeMillis()
            val durationMs = totalSurfSeconds * 1000L
            var videoCount = 0

            while (_isRunning.value && (System.currentTimeMillis() - startTime < durationMs)) {
                videoCount++
                val elapsedSec = ((System.currentTimeMillis() - startTime) / 1000L).toInt()
                val remainingSec = (totalSurfSeconds - elapsedSec).coerceAtLeast(0)

                val watchSeconds = (5..12).random().coerceAtMost(remainingSec.coerceAtLeast(1))
                addLog("Lướt video #$videoCount - Xem ${watchSeconds}s trên $appPackage (Còn lại ${remainingSec}s)...")

                for (s in watchSeconds downTo 1) {
                    if (!_isRunning.value) break
                    val currentElapsed = ((System.currentTimeMillis() - startTime) / 1000L).toInt()
                    val currentRemaining = (totalSurfSeconds - currentElapsed).coerceAtLeast(0)
                    updateOverlay(
                        runningPackage = appPackage,
                        runningLinksInfo = "Lướt feed ( ${currentRemaining}s / ${totalSurfSeconds}s )",
                        statusText = "Đang xem video... (${s}s)"
                    )
                    scriptDelay(1000)
                }

                if (System.currentTimeMillis() - startTime >= durationMs) break

                val displayMetrics = resources.displayMetrics
                val startX = displayMetrics.widthPixels / 2f
                val startY = displayMetrics.heightPixels * 0.75f
                val endY = displayMetrics.heightPixels * 0.25f
                performSwipe(startX, startY, startX, endY, 300)
                scriptDelay(1500)
            }

            addLog("✔ Đã hoàn thành lướt Feed ${totalSurfSeconds}s trên app $appPackage.")
        }

        if (_isRunning.value) {
            updateOverlay(
                runningPackage = "Hoàn thành",
                runningLinksInfo = "Đã xong",
                statusText = "Tất cả app TikTok đã lướt Feed xong!"
            )
            addLog("🎉 ĐÃ HOÀN THÀNH KỊCH BẢN LƯỚT FEED TIKTOK.")
            scriptDelay(3000)
            stopScriptExecution("SurfFeed script completed successfully")
        }
    }

    private suspend fun runCleanRamScript() {
        addLog("==================================================")
        addLog("▶▶▶ BẮT ĐẦU KỊCH BẢN: Dọn dẹp RAM & Đóng App Ngầm ◀◀◀")
        updateOverlay(
            runningPackage = "Hệ thống",
            runningLinksInfo = "Dọn RAM",
            statusText = "Đang dọn dẹp RAM & ứng dụng chạy ngầm..."
        )

        closeAllBackgroundApps()

        if (_isRunning.value) {
            updateOverlay(
                runningPackage = "Hoàn thành",
                runningLinksInfo = "Đã xong",
                statusText = "Đã dọn dẹp RAM thành công!"
            )
            addLog("🎉 ĐÃ TỰ ĐỘNG DỌN DẸP RAM & ĐÓNG ỨNG DỤNG CHẠY NGẦM.")
            scriptDelay(3000)
            stopScriptExecution("CleanRam script completed successfully")
        }
    }

    private suspend fun runCheckAccountsScript() {
        addLog("==================================================")
        addLog("▶▶▶ BẮT ĐẦU KỊCH BẢN: Kiểm tra tài khoản đã login ◀◀◀")
        val selectedApps = AppUtils.getSelectedTikTokApps(this@AutoClickService).toList()
        if (selectedApps.isEmpty()) {
            addLog("⚠️ Chưa chọn app TikTok nào để kiểm tra! Dừng kịch bản...")
            updateOverlay(
                runningPackage = "Chưa chọn app",
                runningLinksInfo = "0 app",
                statusText = "⚠️ Chưa chọn app TikTok nào!"
            )
            scriptDelay(3000)
            stopScriptExecution("No app selected in CheckAccounts script")
            return
        }

        for (appPackage in selectedApps) {
            if (!_isRunning.value) break

            updateOverlay(
                runningPackage = appPackage,
                runningLinksInfo = "Kiểm tra acc",
                statusText = "Đang kiểm tra tài khoản trên $appPackage..."
            )

            val checkResult = checkAndHandleTikTokLogin(appPackage)
            addLog("📌 Trạng thái $appPackage: LoggedIn=${checkResult.isLoggedIn} | Tìm thấy ${checkResult.loggedInUsernames.size} acc đã login: ${checkResult.loggedInUsernames.joinToString()}")
        }

        if (_isRunning.value) {
            updateOverlay(
                runningPackage = "Hoàn thành",
                runningLinksInfo = "Đã xong",
                statusText = "Đã kiểm tra xong tài khoản tất cả các app!"
            )
            addLog("🎉 ĐÃ HOÀN THÀNH KIỂM TRA TÀI KHOẢN TRÊN TẤT CẢ CÁC APP.")
            scriptDelay(3000)
            stopScriptExecution("CheckAccounts script completed successfully")
        }
    }

    private suspend fun randomDelay(minMs: Long, maxMs: Long) {
        val actualDelay = if (minMs >= maxMs) minMs else (minMs..maxMs).random()
        scriptDelay(actualDelay)
    }

    private suspend fun waitForNode(
        timeoutMs: Long = 10000L,
        pollIntervalMs: Long = 500L,
        predicate: suspend (AccessibilityNodeInfo) -> AccessibilityNodeInfo?
    ): AccessibilityNodeInfo? {
        val startTime = System.currentTimeMillis()
        while (System.currentTimeMillis() - startTime < timeoutMs) {
            if (!_isRunning.value) return null
            val root = rootInActiveWindow
            if (root != null) {
                val found = predicate(root)
                if (found != null) return found
            }
            scriptDelay(pollIntervalMs)
        }
        return null
    }

    private suspend fun clickHoSoButton(hoSoNode: AccessibilityNodeInfo): Boolean {
        val (innerCenterX, innerCenterY) = getHumanRandomNodeClickPoint(hoSoNode)
        val rect = Rect().also { hoSoNode.getBoundsInScreen(it) }

        addLog("✔ TÌM THẤY CHÍNH XÁC [content-desc='${UiTexts.HO_SO}'] tại $rect. Tọa độ click: ($innerCenterX, $innerCenterY)")
        addLog("⏳ Đang chờ thêm 5 giây trước khi thực hiện click nút Hồ sơ...")
        updateOverlay(
            runningPackage = _overlayState.value.runningPackage,
            runningLinksInfo = _overlayState.value.runningLinksInfo,
            statusText = "Tìm thấy Hồ sơ. Chờ 5s rồi click..."
        )

        scriptDelay(5000)

        addLog("-> Hết 5s chờ. Re-query fresh node và CLICK nút Hồ sơ...")
        val freshRoot = rootInActiveWindow
        val freshHoSoNode = if (freshRoot != null) {
            findNodeByContentDescExact(freshRoot, UiTexts.HO_SO)
                ?: findTextViewByTextExact(freshRoot, UiTexts.HO_SO)
                ?: hoSoNode
        } else hoSoNode

        val (freshX, freshY) = getHumanRandomNodeClickPoint(freshHoSoNode)
        if (freshX > 0 && freshY > 0) {
            performClick(freshX, freshY)
        } else {
            freshHoSoNode.performAction(AccessibilityNodeInfo.ACTION_CLICK)
        }
        addLog("-> ĐÃ CLICK HỒ SƠ tại ($freshX, $freshY)")
        return true
    }

    private suspend fun openAccountSwitcherPanel(appPackage: String, skipAppReset: Boolean = false): Boolean {
        val checkRoot = rootInActiveWindow
        if (checkRoot != null) {
            val existingPanelNode = findNodeByTextContaining(checkRoot, UiTexts.CHUYEN_DOI_TAI_KHOAN)
                ?: findClickableButtonByText(checkRoot, UiTexts.THEM_TAI_KHOAN)
                ?: findNodeByTextContaining(checkRoot, UiTexts.THEM_TAI_KHOAN)
                ?: findClickableButtonByText(checkRoot, UiTexts.ADD_ACCOUNT)
                ?: findNodeByTextContaining(checkRoot, UiTexts.QUAN_LY_TAI_KHOAN)

            if (existingPanelNode != null) {
                addLog("✔ Panel Chuyển đổi tài khoản đang mở sẵn trên màn hình.")
                return true
            }
        }

        if (!skipAppReset) {
            addLog("▶ Reset ứng dụng $appPackage để vào Hồ sơ -> Mở bảng Chuyển đổi tài khoản mượt mà...")
            closeAllBackgroundApps()

            try {
                val launchIntent = packageManager.getLaunchIntentForPackage(appPackage)
                if (launchIntent != null) {
                    startActivity(launchIntent)
                    addLog("✔ Đã mở lại ứng dụng $appPackage. Chờ 30s cho app khởi động hoàn tất...")
                }
            } catch (e: Exception) {
                addLog("Lỗi mở lại app $appPackage: ${e.localizedMessage}")
            }

            for (s in 30 downTo 1) {
                if (!_isRunning.value) break
                sweepAndClearPopups(timeoutSeconds = 1)
                updateOverlay(
                    runningPackage = appPackage,
                    runningLinksInfo = _overlayState.value.runningLinksInfo,
                    statusText = "Chờ app $appPackage load (${s}s)..."
                )
                scriptDelay(1000)
            }

            addLog("▶ Quét popup & Chờ nút 'Hồ sơ' CHÍNH XÁC (content-desc='Hồ sơ' hoặc TextView text='Hồ sơ') xuất hiện (tối đa 25s)...")
            val hoSoNode = waitForNode(timeoutMs = 25000L, pollIntervalMs = 800L) { root ->
                sweepAndClearPopups(timeoutSeconds = 1)
                findNodeByContentDescExact(root, UiTexts.HO_SO)
                    ?: findTextViewByTextExact(root, UiTexts.HO_SO)
            }

            var isProfileClicked = false
            if (hoSoNode != null) {
                clickHoSoButton(hoSoNode)
                isProfileClicked = true
            } else {
                val currentRoot = rootInActiveWindow
                val trangChuNode = if (currentRoot != null) {
                    findNodeByContentDescExact(currentRoot, UiTexts.TRANG_CHU)
                        ?: findTextViewByTextExact(currentRoot, UiTexts.TRANG_CHU)
                        ?: findNodeByContentDescContaining(currentRoot, UiTexts.TRANG_CHU)
                } else null

                if (trangChuNode != null) {
                    addLog("👉 KHÔNG tìm thấy nút '${UiTexts.HO_SO}', nhưng PHÁT HIỆN ['${UiTexts.TRANG_CHU}']. Click ngẫu nhiên vị trí Hồ sơ tại tọa độ [864,1791][1080,1920]...")
                    val (clickX, clickY) = getRandomClickPointInBounds(864, 1791, 1080, 1920)
                    addLog("-> Tọa độ click ngẫu nhiên: ($clickX, $clickY)")
                    performClick(clickX, clickY)
                    isProfileClicked = true
                }
            }

            if (isProfileClicked) {
                addLog("⏳ Chờ 5s sau khi bấm Hồ sơ để kiểm tra trang Hồ sơ load...")
                scriptDelay(5000)
            } else {
                addLog("⚠️ Cảnh báo: Không tìm thấy nút 'Hồ sơ' hay 'Trang chủ' sau khi mở lại app $appPackage.")
                return false
            }
        }

        val profileRoot = rootInActiveWindow
        val followerNode = if (profileRoot != null) {
            findTextViewByTextExact(profileRoot, "Follower")
                ?: findNodeByTextContaining(profileRoot, "Follower")
                ?: findNodeByTextContaining(profileRoot, "Người theo dõi")
                ?: findNodeByTextContaining(profileRoot, "follower")
        } else null

        if (followerNode != null) {
            val menuNode = if (profileRoot != null) {
                val nodes = mutableListOf<AccessibilityNodeInfo>()
                findAllNodes(profileRoot, nodes)

                val displayMetrics = resources.displayMetrics
                val width = displayMetrics.widthPixels.toFloat()
                val height = displayMetrics.heightPixels.toFloat()

                nodes.firstOrNull { node ->
                    val desc = node.contentDescription?.toString()?.lowercase() ?: ""
                    val txt = node.text?.toString()?.lowercase() ?: ""
                    val resId = node.viewIdResourceName?.lowercase() ?: ""

                    desc.contains("cài đặt") || desc.contains("menu") || desc.contains("settings") || desc.contains("tùy chọn") ||
                            txt.contains("cài đặt") || txt.contains("menu") || txt.contains("settings") ||
                            resId.endsWith(":id/menu") || resId.contains("more_options") || resId.contains("setting")
                } ?: nodes.firstOrNull { node ->
                    val rect = Rect().also { node.getBoundsInScreen(it) }
                    node.isClickable && rect.top < height * 0.15f && rect.left > width * 0.7f
                }
            } else null

            if (menuNode != null) {
                val (mx, my) = getHumanRandomNodeClickPoint(menuNode)
                val rect = Rect().also { menuNode.getBoundsInScreen(it) }
                addLog("👉 PHÁT HIỆN [Follower] trên Hồ sơ. Tìm thấy nút Menu tại $rect. Click tại ($mx, $my)...")
                if (mx > 0 && my > 0) {
                    performClick(mx, my)
                } else {
                    menuNode.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                }
            } else {
                addLog("👉 PHÁT HIỆN [Follower] trên Hồ sơ. Không tìm thấy node nút Menu, click vị trí [949,79][1059,184]...")
                val (menuX, menuY) = getRandomClickPointInBounds(949, 79, 1059, 184)
                performClick(menuX, menuY)
            }

            addLog("⏳ Chờ 5s cho 'Cài đặt và quyền riêng tư' xuất hiện...")
            scriptDelay(5000)

            val settingsRoot = rootInActiveWindow
            val settingsNode = if (settingsRoot != null) {
                findNodeByContentDescExact(settingsRoot, "Cài đặt và quyền riêng tư")
                    ?: findTextViewByTextExact(settingsRoot, "Cài đặt và quyền riêng tư")
                    ?: findNodeByTextContaining(settingsRoot, "Cài đặt và quyền riêng tư")
                    ?: findNodeByTextContaining(settingsRoot, "Cài đặt")
                    ?: findNodeByContentDescContaining(settingsRoot, "Cài đặt")
            } else null

            if (settingsNode != null) {
                val (sx, sy) = getHumanRandomNodeClickPoint(settingsNode)
                addLog("👉 Click nút 'Cài đặt và quyền riêng tư' tại ($sx, $sy)...")
                if (sx > 0 && sy > 0) {
                    performClick(sx, sy)
                } else {
                    settingsNode.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                }

                addLog("⏳ Chờ 5s cho 'Hoạt động' xuất hiện...")
                scriptDelay(5000)

                val displayMetrics = resources.displayMetrics
                val width = displayMetrics.widthPixels.toFloat()
                val height = displayMetrics.heightPixels.toFloat()

                val startX = width * 0.5f
                val startY = height * 0.75f
                val endY = height * 0.25f

                addLog("👉 Vuốt màn hình Cài đặt vuốt lên tìm nút 'Chuyển đổi tài khoản' (tối đa 10 lần)...")
                var switchAccNode: AccessibilityNodeInfo? = null
                for (swipeAttempt in 1..10) {
                    val checkScrollRoot = rootInActiveWindow
                    if (checkScrollRoot != null) {
                        switchAccNode = findNodeByContentDescExact(checkScrollRoot, UiTexts.CHUYEN_DOI_TAI_KHOAN)
                            ?: findTextViewByTextExact(checkScrollRoot, UiTexts.CHUYEN_DOI_TAI_KHOAN)
                            ?: findNodeByTextContaining(checkScrollRoot, UiTexts.CHUYEN_DOI_TAI_KHOAN)
                    }

                    if (switchAccNode != null) {
                        addLog("✔ PHÁT HIỆN phím '${UiTexts.CHUYEN_DOI_TAI_KHOAN}' ở lần vuốt $swipeAttempt/10!")
                        break
                    }

                    addLog("-> Lần vuốt $swipeAttempt/10...")
                    performSwipe(startX, startY, startX, endY, 300)
                    scriptDelay(1500)
                }

                if (switchAccNode != null) {
                    val (cx, cy) = getHumanRandomNodeClickPoint(switchAccNode)
                    val rect = Rect().also { switchAccNode.getBoundsInScreen(it) }
                    addLog("👉 Click phím '${UiTexts.CHUYEN_DOI_TAI_KHOAN}' tại $rect (Tọa độ: $cx, $cy)...")
                    if (cx > 0 && cy > 0) {
                        performClick(cx, cy)
                    } else {
                        switchAccNode.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                    }

                    addLog("⏳ Chờ 5s cho bảng Chuyển đổi tài khoản xuất hiện...")
                    scriptDelay(5000)

                    val panelOpenedNode = waitForNode(timeoutMs = 10000L, pollIntervalMs = 500L) { panelRoot ->
                        findNodeByTextContaining(panelRoot, UiTexts.CHUYEN_DOI_TAI_KHOAN)
                            ?: findClickableButtonByText(panelRoot, UiTexts.THEM_TAI_KHOAN)
                            ?: findNodeByTextContaining(panelRoot, UiTexts.THEM_TAI_KHOAN)
                            ?: findClickableButtonByText(panelRoot, UiTexts.ADD_ACCOUNT)
                            ?: findNodeByTextContaining(panelRoot, UiTexts.QUAN_LY_TAI_KHOAN)
                    }
                    if (panelOpenedNode != null) {
                        addLog("✔ Đã mở thành công bảng Chuyển đổi tài khoản qua Menu Cài đặt.")
                        return true
                    } else {
                        addLog("⚠️ Cảnh báo: Đã click phím '${UiTexts.CHUYEN_DOI_TAI_KHOAN}' nhưng bảng Chuyển đổi tài khoản chưa xuất hiện.")
                    }
                } else {
                    addLog("⚠️ Không thấy phím '${UiTexts.CHUYEN_DOI_TAI_KHOAN}' sau 10 lần vuốt. KHÔNG click tọa độ mù!")
                    if (skipAppReset) {
                        addLog("👉 Thao tác lại từ bước đóng app & bật lại app $appPackage...")
                        return openAccountSwitcherPanel(appPackage, skipAppReset = false)
                    } else {
                        return false
                    }
                }
            } else {
                addLog("⚠️ Cảnh báo: Không tìm thấy nút 'Cài đặt và quyền riêng tư' trên Menu!")
            }
        } else {
            addLog("⚠️ Cảnh báo: Không tìm thấy nút/thông tin 'Follower' trên màn hình Hồ sơ.")
        }

        addLog("▶ [Fallback]: Thử mở panel Chuyển đổi tài khoản bằng nút chuyển đổi trực tiếp trên Hồ sơ...")
        val profileRoot2 = rootInActiveWindow
        val switchBtn = if (profileRoot2 != null) {
            val buttons = findAllButtons(profileRoot2)
            addLog("• Quét tổng số buttons trên Hồ sơ: Tìm thấy ${buttons.size} buttons.")
            buttons.getOrNull(3) ?: buttons.getOrNull(2) ?: buttons.lastOrNull()
        } else null

        if (switchBtn != null) {
            val (bx, by) = getHumanRandomNodeClickPoint(switchBtn)
            val btnRect = Rect().also { switchBtn.getBoundsInScreen(it) }
            addLog("👉 Click Button Chuyển đổi tài khoản tại $btnRect (Tọa độ: $bx, $by) để mở panel...")
            if (bx > 0 && by > 0) {
                performClick(bx, by)
            } else {
                switchBtn.performAction(AccessibilityNodeInfo.ACTION_CLICK)
            }

            addLog("⏳ Đang chờ panel 'Chuyển đổi tài khoản' xuất hiện...")
            val panelOpenedNode = waitForNode(timeoutMs = 12000L, pollIntervalMs = 500L) { panelRoot ->
                findNodeByTextContaining(panelRoot, UiTexts.CHUYEN_DOI_TAI_KHOAN)
                    ?: findClickableButtonByText(panelRoot, UiTexts.THEM_TAI_KHOAN)
                    ?: findNodeByTextContaining(panelRoot, UiTexts.THEM_TAI_KHOAN)
                    ?: findClickableButtonByText(panelRoot, UiTexts.ADD_ACCOUNT)
                    ?: findNodeByTextContaining(panelRoot, UiTexts.QUAN_LY_TAI_KHOAN)
            }
            return panelOpenedNode != null
        } else {
            addLog("⚠️ Cảnh báo: Không tìm thấy Button Chuyển đổi tài khoản trên Hồ sơ.")
            return false
        }
    }

    private suspend fun switchToAccountAndPrepare(appPackage: String, username: String) {
        addLog("▶ [BƯỚC 1]: Reset app, mở Hồ sơ -> Bấm chọn User '$username'...")

        openAccountSwitcherPanel(appPackage)

        val rootNode = rootInActiveWindow
        val userNode = if (rootNode != null) {
            findNodeByText(rootNode, username) ?: findNodeByTextContaining(rootNode, username)
        } else null

        if (userNode != null) {
            val (ux, uy) = getHumanRandomNodeClickPoint(userNode)
            addLog("👉 Bấm chọn User '$username' tại ($ux, $uy)...")
            if (ux > 0 && uy > 0) {
                performClick(ux, uy)
            } else {
                userNode.performAction(AccessibilityNodeInfo.ACTION_CLICK)
            }
        } else {
            addLog("• User '$username' hiện đã được chọn hoặc đang active.")
        }

        randomDelay(3000, 5000)

        addLog("▶ [BƯỚC 2]: Tắt app hoàn toàn và bật lại...")
        closeAllBackgroundApps()

        val launchIntent = packageManager.getLaunchIntentForPackage(appPackage)
        if (launchIntent != null) {
            startActivity(launchIntent)
            addLog("✔ Đã bật lại app $appPackage. Chờ 30s cho app khởi động hoàn tất...")
        }

        for (s in 30 downTo 1) {
            if (!_isRunning.value) break
            sweepAndClearPopups(timeoutSeconds = 1)
            updateOverlay(
                runningPackage = appPackage,
                runningLinksInfo = "Bật lại app",
                statusText = "Chờ app $appPackage load (${s}s)..."
            )
            scriptDelay(1000)
        }

        addLog("⏳ Chờ dọn dẹp các popup xuất hiện (tối đa 25s)...")
        val startTime = System.currentTimeMillis()
        while (System.currentTimeMillis() - startTime < 25000) {
            if (!_isRunning.value) break
            sweepAndClearPopups(timeoutSeconds = 2)
            randomDelay(800, 1200)
        }

        addLog("✅ Đã sẵn sàng bắt đầu xem video cho user '$username'.")
    }

    private suspend fun verifyLoggedInAccountsOnApp(appPackage: String, skipAppReset: Boolean = false): Pair<List<String>, Boolean> {
        addLog("==================================================")
        addLog("=== KIỂM TRA & XÁC NHẬN TÀI KHOẢN ĐÃ LOGIN TRÊN APP: $appPackage ===")

        val panelOpened = openAccountSwitcherPanel(appPackage, skipAppReset = skipAppReset)
        if (!panelOpened) {
            addLog("⚠️ Không thể mở panel Chuyển đổi tài khoản trên $appPackage.")
        }

        val panelRoot = rootInActiveWindow
        if (panelRoot != null) {
            val allNodes = mutableListOf<AccessibilityNodeInfo>()
            findAllNodes(panelRoot, allNodes)

            addLog("• [DEBUG MÀN HÌNH]: Quét tổng số ${allNodes.size} phần tử trên panel Chuyển đổi tài khoản:")

            val loggedInUsernames = mutableListOf<String>()
            var canAddMoreAccount = false

            val reservedExactUiTexts = listOf(
                "chuyển đổi tài khoản", "thêm tài khoản", "quản lý tài khoản", "hồ sơ",
                "đã follow", "follower", "người theo dõi", "thích", "bạn bè", "trang chủ", "hộp thư",
                "cài đặt", "quyền riêng tư", "cài đặt và quyền riêng tư", "đăng xuất",
                "thêm", "xóa", "sửa", "ok", "hủy", "thông báo", "live", "video",
                "switch account", "add account", "manage account", "manage accounts", "profile", "following",
                "followers", "likes", "friends", "home", "inbox", "settings", "privacy",
                "settings and privacy", "tài khoản", "đang sử dụng", "sử dụng tài khoản", "tạo tài khoản",
                "log out", "logout", "active", "đóng", "trang tính dưới cùng", "dấu kiểm",
                "close", "bottom sheet", "check mark", "checkmark", "tick", "quay lại", "tiếp tục", "chia sẻ"
            )

            fun isReservedUiText(txt: String): Boolean {
                val clean = txt.trim().lowercase()
                if (clean.isBlank()) return true
                if (reservedExactUiTexts.any { clean == it }) return true
                return reservedExactUiTexts.any { phrase ->
                    phrase.contains(" ") && (clean == phrase || clean.startsWith(phrase) || clean.endsWith(phrase))
                }
            }

            fun hasAnyClickableAncestor(node: AccessibilityNodeInfo?): Boolean {
                var parent = node?.parent
                while (parent != null) {
                    if (parent.isClickable) return true
                    parent = parent.parent
                }
                return false
            }

            allNodes.forEachIndexed { index, node ->
                val className = node.className?.toString() ?: ""
                val resId = node.viewIdResourceName ?: ""
                val rawTxt = node.text?.toString()?.trim()
                    ?: node.contentDescription?.toString()?.trim()
                    ?: ""
                val rect = Rect().also { node.getBoundsInScreen(it) }

                if (rawTxt.isNotBlank()) {
                    addLog("   Node #$index [$className]: '$rawTxt' | ResID: '$resId' | Tọa độ: $rect")

                    if (rawTxt.contains(UiTexts.THEM_TAI_KHOAN, ignoreCase = true) || rawTxt.contains(UiTexts.ADD_ACCOUNT, ignoreCase = true)) {
                        canAddMoreAccount = true
                        addLog("   👉 [Option]: Tìm thấy nút ['${UiTexts.THEM_TAI_KHOAN}'] -> Cho phép đăng nhập thêm acc mới.")
                    }
                }

                val cleanCandidate = rawTxt.substringBefore(" (").trim()

                if (cleanCandidate.isNotBlank() && cleanCandidate.length in 2..35 && !isReservedUiText(cleanCandidate)) {
                    val isTextOrButton = className.contains("TextView", ignoreCase = true) ||
                            className.contains("Text", ignoreCase = true) ||
                            className.contains("Button", ignoreCase = true)

                    val hasPackageResourceId = resId.startsWith("$appPackage:id/") ||
                            resId.contains("$appPackage:id/") ||
                            (resId.contains(":id/") && !resId.startsWith("android:") && !resId.contains("com.google"))

                    val isClickableTree = node.isClickable || hasAnyClickableAncestor(node)

                    if (hasPackageResourceId || isClickableTree || isTextOrButton) {
                        if (!loggedInUsernames.contains(cleanCandidate)) {
                            loggedInUsernames.add(cleanCandidate)
                            addLog("   🎯 [LẤY USERNAME]: Extract -> '$cleanCandidate' (Class: $className, ResID: '$resId', ClickableTree: $isClickableTree)")
                        }
                    }
                }
            }

            if (loggedInUsernames.isEmpty()) {
                addLog("• Thử fallback quét tất cả text khả thi trong danh sách tài khoản...")
                allNodes.forEach { node ->
                    val className = node.className?.toString() ?: ""
                    val rawTxt = node.text?.toString()?.trim()
                        ?: node.contentDescription?.toString()?.trim()
                        ?: ""
                    val cleanCandidate = rawTxt.substringBefore(" (").trim()

                    if (cleanCandidate.isNotBlank() && cleanCandidate.length in 2..35 && !isReservedUiText(cleanCandidate)) {
                        if (!loggedInUsernames.contains(cleanCandidate)) {
                            loggedInUsernames.add(cleanCandidate)
                            addLog("   🎯 [FALLBACK USERNAME]: Extract -> '$cleanCandidate' (Class: $className)")
                        }
                    }
                }
            }

            addLog("==================================================")
            addLog("📋 DANH SÁCH CÁC TÀI KHOẢN ĐÃ LOGIN TRÊN APP ($appPackage):")
            if (loggedInUsernames.isNotEmpty()) {
                loggedInUsernames.forEachIndexed { index, user ->
                    addLog("  🔹 ACC #${index + 1}: $user")
                }
            } else {
                addLog("  ⚠️ Không tìm thấy tài khoản nào trong danh sách đã login!")
            }
            addLog("  📌 Trạng thái có thể 'Thêm tài khoản': ${if (canAddMoreAccount) "CÓ" else "KHÔNG"}")
            addLog("==================================================")

            return Pair(loggedInUsernames, canAddMoreAccount)
        }
        return Pair(emptyList(), false)
    }

    private suspend fun openAppInfoAndClearData(packageName: String) {
        try {
            addLog("Mở Cài đặt ứng dụng để xóa bộ nhớ đệm $packageName...")
            val intent = Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = Uri.parse("package:$packageName")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(intent)
            scriptDelay(2000)

            val rootNode = rootInActiveWindow
            if (rootNode != null) {
                val storageNode = findNodeByTextContaining(rootNode, "Lưu trữ")
                    ?: findNodeByTextContaining(rootNode, "Storage")
                if (storageNode != null) {
                    val (cx, cy) = getHumanRandomNodeClickPoint(storageNode)
                    if (cx > 0 && cy > 0) {
                        performClick(cx, cy)
                    } else {
                        storageNode.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                    }
                    scriptDelay(1500)

                    val newRoot = rootInActiveWindow
                    if (newRoot != null) {
                        val clearCacheNode = findNodeByTextContaining(newRoot, "Xóa bộ nhớ đệm")
                            ?: findNodeByTextContaining(newRoot, "Clear cache")
                        if (clearCacheNode != null) {
                            val (x, y) = getHumanRandomNodeClickPoint(clearCacheNode)
                            if (x > 0 && y > 0) {
                                performClick(x, y)
                            } else {
                                clearCacheNode.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                            }
                            scriptDelay(1000)

                            val confirmRoot = rootInActiveWindow
                            if (confirmRoot != null) {
                                val okNode = findNodeByText(confirmRoot, "OK")
                                    ?: findNodeByTextContaining(confirmRoot, "Xóa")
                                okNode?.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                            }
                        }
                    }
                }
            }
        } catch (e: Exception) {
            addLog("Không thể tự động xóa bộ nhớ đệm qua Settings: ${e.localizedMessage}")
        }
        performGlobalAction(GLOBAL_ACTION_HOME)
        addLog("⏳ Đã quay về màn hình chính. Chờ 3s cho máy load xong...")
        scriptDelay(3000)
    }

    private suspend fun logRecentsNodesDebug(rootNode: AccessibilityNodeInfo) {
        val allNodes = mutableListOf<AccessibilityNodeInfo>()
        findAllNodes(rootNode, allNodes)
        addLog("🔍 [DEBUG RECENTS]: Màn hình Recents có tổng cộng ${allNodes.size} nodes:")
        allNodes.take(50).forEachIndexed { i, node ->
            val rect = Rect().also { node.getBoundsInScreen(it) }
            val txt = node.text?.toString()?.trim() ?: ""
            val desc = node.contentDescription?.toString()?.trim() ?: ""
            val resId = node.viewIdResourceName ?: ""
            val cls = node.className?.toString() ?: ""
            addLog("   #$i [$cls]: text='$txt' | desc='$desc' | resId='$resId' | scrollable=${node.isScrollable} | bounds=$rect")
        }
    }

    private suspend fun closeAllBackgroundApps() {
        addLog("▶ Mở màn hình Recents để dọn dẹp RAM & đóng ứng dụng ngầm...")
        updateOverlay(
            runningPackage = _overlayState.value.runningPackage,
            runningLinksInfo = "Dọn dẹp RAM",
            statusText = "Mở Recents đóng app chạy ngầm..."
        )

        performGlobalAction(GLOBAL_ACTION_RECENTS)
        scriptDelay(1500)

        var rootNode = rootInActiveWindow
        if (rootNode == null) {
            addLog("⚠️ Không thể lấy rootInActiveWindow khi mở Recents. Quay về Home...")
            performGlobalAction(GLOBAL_ACTION_HOME)
            scriptDelay(2000)
            return
        }

        val clearKeywords = listOf("xóa tất cả", "đóng tất cả", "clear all", "close all", "xóa hết", "dọn dẹp", "clear_all", "dismiss_all")

        fun findClearNode(root: AccessibilityNodeInfo): AccessibilityNodeInfo? {
            val nodes = mutableListOf<AccessibilityNodeInfo>()
            findAllNodes(root, nodes)
            for (node in nodes) {
                val txt = node.text?.toString()?.lowercase() ?: ""
                val desc = node.contentDescription?.toString()?.lowercase() ?: ""
                val resId = node.viewIdResourceName?.lowercase() ?: ""

                if (clearKeywords.any { txt.contains(it) || desc.contains(it) || resId.contains(it) }) {
                    return node
                }
            }
            return null
        }

        var clearAllNode = findClearNode(rootNode)

        if (clearAllNode == null) {
            logRecentsNodesDebug(rootNode)

            val allNodes = mutableListOf<AccessibilityNodeInfo>()
            findAllNodes(rootNode, allNodes)
            val scrollableNode = allNodes.firstOrNull { it.isScrollable }

            if (scrollableNode != null) {
                addLog("👉 Thử cuộn container Recents tìm phím Đóng tất cả...")
                scrollableNode.performAction(AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD) ||
                        scrollableNode.performAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD)
                scriptDelay(1200)

                rootNode = rootInActiveWindow
                if (rootNode != null) {
                    clearAllNode = findClearNode(rootNode)
                }
            }
        }

        if (clearAllNode != null) {
            val (clickX, clickY) = getHumanRandomNodeClickPoint(clearAllNode)
            val rect = Rect().also { clearAllNode.getBoundsInScreen(it) }
            addLog("✔ Tìm thấy phím 'Đóng tất cả' tại $rect. Tiến hành click ($clickX, $clickY)...")

            if (clickX > 0 && clickY > 0) {
                performClick(clickX, clickY)
            } else {
                clearAllNode.performAction(AccessibilityNodeInfo.ACTION_CLICK)
            }
            scriptDelay(1500)
        } else {
            addLog("⚠️ Không tìm thấy phím 'Đóng tất cả' trong Recents. Bỏ qua bước đóng ứng dụng ngầm.")
        }

        performGlobalAction(GLOBAL_ACTION_HOME)
        addLog("⏳ Đã quay về màn hình chính. Chờ 3s...")
        scriptDelay(3000)
        addLog("✅ Đã hoàn thành đóng ứng dụng chạy ngầm & dọn dẹp RAM.")
    }

    private suspend fun sweepAndClearPopups(
        timeoutSeconds: Int = 5,
        currentUsername: String? = null,
        appPackage: String? = null
    ): Boolean {
        val startTime = System.currentTimeMillis()
        var handledAny = false

        while (System.currentTimeMillis() - startTime < timeoutSeconds * 1000L) {
            if (!_isRunning.value) break
            val rootNode = rootInActiveWindow
            if (rootNode == null) {
                scriptDelay(1000)
                continue
            }

            var popupFoundInThisPass = false

            // 1. Popup "Tài khoản của bạn đã bị đăng xuất" / "Your account was logged out"
            val loggedOutText = findNodeByTextContaining(rootNode, "Tài khoản của bạn đã bị đăng xuất")
                ?: findNodeByTextContaining(rootNode, "Your account was logged out")
                ?: findNodeByTextContaining(rootNode, "đã bị đăng xuất")
            if (loggedOutText != null) {
                addLog("⚡ PHÁT HIỆN POPUP BỊ ĐĂNG XUẤT ('Tài khoản của bạn đã bị đăng xuất')!")
                val okBtn = findNodeByText(rootNode, "OK") ?: findClickableButtonByText(rootNode, "OK")
                if (okBtn != null) {
                    val (cx, cy) = getHumanRandomNodeClickPoint(okBtn)
                    if (cx > 0 && cy > 0) {
                        performClick(cx, cy)
                    } else {
                        okBtn.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                    }
                    scriptDelay(3000)
                }
                if (!appPackage.isNullOrBlank()) {
                    addLog("Thực hiện xóa dữ liệu ứng dụng $appPackage do bị đăng xuất...")
                    openAppInfoAndClearData(appPackage)
                }
                popupFoundInThisPass = true
                handledAny = true
                continue
            }

            // 1.1 Popup "Tài khoản của bạn đã bị cấm" / "Your account was permanently banned"
            val bannedText = findNodeByTextContaining(rootNode, "Tài khoản của bạn đã bị cấm")
                ?: findNodeByTextContaining(rootNode, "Your account was permanently banned")
                ?: findNodeByTextContaining(rootNode, "bị cấm")
            if (bannedText != null) {
                addLog("⚡ PHÁT HIỆN TÀI KHOẢN BỊ CẤM ('Your account was permanently banned')!")

                val dismissBtn = findNodeByText(rootNode, "Bỏ qua")
                    ?: findNodeByText(rootNode, "Dismiss")
                    ?: findNodeByText(rootNode, "OK")
                    ?: findClickableButtonByText(rootNode, "OK")
                if (dismissBtn != null) {
                    val (cx, cy) = getHumanRandomNodeClickPoint(dismissBtn)
                    if (cx > 0 && cy > 0) {
                        performClick(cx, cy)
                    } else {
                        dismissBtn.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                    }
                    scriptDelay(3000)
                }

                if (!appPackage.isNullOrBlank()) {
                    closeAllBackgroundApps()
                    openAppInfoAndClearData(appPackage)
                }
                popupFoundInThisPass = true
                handledAny = true
                continue
            }

            // 1.2 Popup "Tài khoản của bạn đã bị đình chỉ" / "Your account has been suspended"
            val suspendedText = findNodeByTextContaining(rootNode, "Tài khoản của bạn đã bị đình chỉ")
                ?: findNodeByTextContaining(rootNode, "Your account has been suspended")
                ?: findNodeByTextContaining(rootNode, "bị đình chỉ")
            if (suspendedText != null) {
                addLog("⚡ PHÁT HIỆN TÀI KHOẢN BỊ ĐÌNH CHỈ ('Your account has been suspended')!")

                val okBtn = findNodeByText(rootNode, "OK")
                    ?: findNodeByText(rootNode, "Bỏ qua")
                    ?: findClickableButtonByText(rootNode, "OK")
                if (okBtn != null) {
                    val (cx, cy) = getHumanRandomNodeClickPoint(okBtn)
                    if (cx > 0 && cy > 0) {
                        performClick(cx, cy)
                    } else {
                        okBtn.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                    }
                    scriptDelay(3000)
                }

                if (!appPackage.isNullOrBlank()) {
                    closeAllBackgroundApps()
                    openAppInfoAndClearData(appPackage)
                }
                popupFoundInThisPass = true
                handledAny = true
                continue
            }

            // 2. Popup "Chọn sở thích" / "Chọn chủ đề bạn thích"
            val skipInterestBtn = findClickableButtonByText(rootNode, "Bỏ qua")
                ?: findNodeByTextContaining(rootNode, UiTexts.BO_QUA)
                ?: findNodeByTextContaining(rootNode, "Skip")
            val interestHeading = findNodeByTextContaining(rootNode, "sở thích")
                ?: findNodeByTextContaining(rootNode, "interests")
                ?: findNodeByTextContaining(rootNode, "chủ đề bạn thích")
                ?: findNodeByTextContaining(rootNode, "Chọn chủ đề bạn thích")
            if (skipInterestBtn != null && interestHeading != null) {
                val (cx, cy) = getHumanRandomNodeClickPoint(skipInterestBtn)
                addLog("👉 PHÁT HIỆN POPUP 'Chọn sở thích/chủ đề'. Click 'Bỏ qua' tại ($cx, $cy)...")
                if (cx > 0 && cy > 0) {
                    performClick(cx, cy)
                } else {
                    skipInterestBtn.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                }
                popupFoundInThisPass = true
                handledAny = true
                scriptDelay(3000)
                continue
            }

            // 3. Popup "Điều khoản và chính sách của TikTok"
            val dieuKhoanNode = findNodeByTextContaining(rootNode, UiTexts.DIEU_KHOAN_VA_CHINH_SACH)
            if (dieuKhoanNode != null) {
                val dongYNode = findClickableButtonByText(rootNode, UiTexts.DONG_Y_VA_TIEP_TUC)
                    ?: findNodeByTextContaining(rootNode, UiTexts.DONG_Y_VA_TIEP_TUC)
                if (dongYNode != null) {
                    val (cx, cy) = getHumanRandomNodeClickPoint(dongYNode)
                    addLog("👉 PHÁT HIỆN POPUP ['${UiTexts.DIEU_KHOAN_VA_CHINH_SACH}']. Click ['${UiTexts.DONG_Y_VA_TIEP_TUC}'] tại ($cx, $cy)...")
                    if (cx > 0 && cy > 0) {
                        performClick(cx, cy)
                    } else {
                        dongYNode.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                    }
                    popupFoundInThisPass = true
                    handledAny = true
                    scriptDelay(3000)
                    continue
                }
            }

            // 4. Màn hình / Button "Bỏ qua"
            val boQuaNode = findClickableButtonByText(rootNode, UiTexts.BO_QUA)
                ?: findNodeByTextContaining(rootNode, UiTexts.BO_QUA)
            if (boQuaNode != null) {
                val (cx, cy) = getHumanRandomNodeClickPoint(boQuaNode)
                addLog("👉 PHÁT HIỆN nút ['${UiTexts.BO_QUA}']. Tiến hành CLICK tại ($cx, $cy)...")
                if (cx > 0 && cy > 0) {
                    performClick(cx, cy)
                } else {
                    boQuaNode.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                }
                popupFoundInThisPass = true
                handledAny = true
                scriptDelay(3000)
                continue
            }

            // 5. Popup "Không quan tâm"
            val khongQuanTamNode = findNodeByText(rootNode, UiTexts.KHONG_QUAN_TAM)
                ?: findNodeByTextContaining(rootNode, UiTexts.KHONG_QUAN_TAM)
            if (khongQuanTamNode != null) {
                val (cx, cy) = getHumanRandomNodeClickPoint(khongQuanTamNode)
                addLog("👉 PHÁT HIỆN POPUP ['${UiTexts.KHONG_QUAN_TAM}']. Tiến hành CLICK tại ($cx, $cy)...")
                if (cx > 0 && cy > 0) {
                    performClick(cx, cy)
                } else {
                    khongQuanTamNode.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                }
                popupFoundInThisPass = true
                handledAny = true
                scriptDelay(3000)
                continue
            }

            // 6. Popup "Truy cập vào danh bạ"
            val contactsNode = findNodeByTextContaining(rootNode, "danh bạ")
                ?: findNodeByTextContaining(rootNode, "access your contacts")
                ?: findNodeByTextContaining(rootNode, "Cho phép TikTok truy cập")
            if (contactsNode != null) {
                val refuseNode = findNodeByTextContaining(rootNode, "Từ chối")
                    ?: findNodeByTextContaining(rootNode, "Deny")
                    ?: findNodeByTextContaining(rootNode, "Don't allow")
                    ?: findNodeByTextContaining(rootNode, UiTexts.CHO_PHEP)
                if (refuseNode != null) {
                    val (cx, cy) = getHumanRandomNodeClickPoint(refuseNode)
                    addLog("👉 PHÁT HIỆN POPUP Quyền Danh Bạ. Tiến hành CLICK tại ($cx, $cy)...")
                    if (cx > 0 && cy > 0) {
                        performClick(cx, cy)
                    } else {
                        refuseNode.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                    }
                    popupFoundInThisPass = true
                    handledAny = true
                    scriptDelay(3000)
                    continue
                }
            }

            // 6.1 Popup "Cho phép TikTok truy cập vào email & Facebook" -> Click "Không cho phép"
            val fbEmailAccessNode = findNodeByTextContaining(rootNode, "danh sách bạn bè trên Facebook")
                ?: findNodeByTextContaining(rootNode, "truy cập vào email")
                ?: findNodeByTextContaining(rootNode, "Cho phép TikTok có quyền truy cập")
            if (fbEmailAccessNode != null) {
                val khongChoPhepBtn = findClickableButtonByText(rootNode, "Không cho phép")
                    ?: findNodeByText(rootNode, "Không cho phép")
                    ?: findNodeByTextContaining(rootNode, "Không cho phép")
                    ?: findNodeByTextContaining(rootNode, "Don't allow")
                    ?: findNodeByTextContaining(rootNode, "Deny")

                if (khongChoPhepBtn != null) {
                    val (cx, cy) = getHumanRandomNodeClickPoint(khongChoPhepBtn)
                    addLog("👉 PHÁT HIỆN POPUP Quyền Facebook/Email. Click ['Không cho phép'] tại ($cx, $cy)...")
                    if (cx > 0 && cy > 0) {
                        performClick(cx, cy)
                    } else {
                        khongChoPhepBtn.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                    }
                    popupFoundInThisPass = true
                    handledAny = true
                    scriptDelay(3000)
                    continue
                }
            }

            // 7. Popup "Follow bạn bè của bạn" & "Những người bạn có thể biết"
            val followFriends = findNodeByTextContaining(rootNode, "Follow bạn bè")
                ?: findNodeByTextContaining(rootNode, "Follow your friends")
            val peopleYouMayKnow = findNodeByTextContaining(rootNode, "bạn có thể biết")
                ?: findNodeByTextContaining(rootNode, "People you may know")
            if (followFriends != null || peopleYouMayKnow != null) {
                addLog("👉 PHÁT HIỆN POPUP gợi ý bạn bè. Thực hiện phím BACK máy để tắt...")
                performGlobalAction(GLOBAL_ACTION_BACK)
                popupFoundInThisPass = true
                handledAny = true
                scriptDelay(3000)
                continue
            }

            // 8. Popup / Màn hình "Vuốt lên" -> Click "Bắt đầu xem" (hoặc vuốt lên)
            val vuotLenNode = findNodeByText(rootNode, UiTexts.VUOT_LEN)
                ?: findNodeByTextContaining(rootNode, UiTexts.VUOT_LEN)
                ?: findNodeByTextContaining(rootNode, "Swipe up")
            if (vuotLenNode != null) {
                val batDauXemNode = findClickableButtonByText(rootNode, UiTexts.BAT_DAU_XEM)
                    ?: findNodeByTextContaining(rootNode, UiTexts.BAT_DAU_XEM)

                if (batDauXemNode != null) {
                    val (cx, cy) = getHumanRandomNodeClickPoint(batDauXemNode)
                    addLog("👉 PHÁT HIỆN ['${UiTexts.VUOT_LEN}']. Click nút ['${UiTexts.BAT_DAU_XEM}'] tại ($cx, $cy)...")
                    if (cx > 0 && cy > 0) {
                        performClick(cx, cy)
                    } else {
                        batDauXemNode.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                    }
                } else {
                    val displayMetrics = resources.displayMetrics
                    val width = displayMetrics.widthPixels.toFloat()
                    val height = displayMetrics.heightPixels.toFloat()

                    val startX = (width * 0.2f) + (Math.random().toFloat() * (width * 0.6f))
                    val startY = (height * 0.75f) + (Math.random().toFloat() * (height * 0.20f))
                    val endY = (startY - (height * (2f / 3f))).coerceAtLeast(10f)

                    addLog("👉 PHÁT HIỆN MÀN HÌNH HƯỚNG DẪN ['${UiTexts.VUOT_LEN}']. Thực hiện VUỐT LÊN 2/3 màn hình...")
                    performSwipe(startX, startY, startX, endY, 350)
                }
                popupFoundInThisPass = true
                handledAny = true
                scriptDelay(3000)
                continue
            }

            if (!popupFoundInThisPass) {
                break
            }
        }

        return handledAny
    }

    private suspend fun checkAndHandleTikTokLogin(appPackage: String): AccountCheckResult {
        addLog("==================================================")
        addLog("=== KIỂM TRA TÌNH TRẠNG LOGIN & LẤY DANH SÁCH ACC TRÊN APP: $appPackage ===")

        closeAllBackgroundApps()

        addLog("Đang mở ứng dụng $appPackage...")
        updateOverlay(
            runningPackage = appPackage,
            runningLinksInfo = "Kiểm tra login",
            statusText = "Đang mở ứng dụng $appPackage..."
        )

        try {
            val launchIntent = packageManager.getLaunchIntentForPackage(appPackage)
            if (launchIntent != null) {
                startActivity(launchIntent)
                addLog("✔ Đã mở app $appPackage. Chờ 30s cho ứng dụng khởi động hoàn tất...")
            } else {
                addLog("Không tìm thấy intent mở trực tiếp package $appPackage, thử Intent mặc định...")
            }
        } catch (e: Exception) {
            addLog("Lỗi mở app TikTok ($appPackage): ${e.localizedMessage}")
        }

        for (s in 30 downTo 1) {
            if (!_isRunning.value) return AccountCheckResult(false)
            sweepAndClearPopups(timeoutSeconds = 1)
            updateOverlay(
                runningPackage = appPackage,
                runningLinksInfo = "Kiểm tra login",
                statusText = "Chờ app $appPackage load (${s}s)..."
            )
            scriptDelay(1000)
        }

        addLog("▶ Quét popup & Chờ nút 'Hồ sơ' (content-desc='Hồ sơ' hoặc text='Hồ sơ') xuất hiện (tối đa 25s)...")
        val hoSoNode = waitForNode(timeoutMs = 25000L, pollIntervalMs = 800L) { root ->
            sweepAndClearPopups(timeoutSeconds = 1)
            findNodeByContentDescExact(root, UiTexts.HO_SO)
                ?: findTextViewByTextExact(root, UiTexts.HO_SO)
        }

        var isProfileClicked = false
        if (hoSoNode != null) {
            clickHoSoButton(hoSoNode)
            isProfileClicked = true
        } else {
            val currentRoot = rootInActiveWindow
            val trangChuNode = if (currentRoot != null) {
                findNodeByContentDescExact(currentRoot, UiTexts.TRANG_CHU)
                    ?: findTextViewByTextExact(currentRoot, UiTexts.TRANG_CHU)
                    ?: findNodeByContentDescContaining(currentRoot, UiTexts.TRANG_CHU)
            } else null

            if (trangChuNode != null) {
                addLog("👉 KHÔNG tìm thấy nút '${UiTexts.HO_SO}', nhưng PHÁT HIỆN ['${UiTexts.TRANG_CHU}']. Click ngẫu nhiên vị trí Hồ sơ tại tọa độ [864,1791][1080,1920]...")
                val (clickX, clickY) = getRandomClickPointInBounds(864, 1791, 1080, 1920)
                addLog("-> Tọa độ click ngẫu nhiên: ($clickX, $clickY)")
                performClick(clickX, clickY)
                isProfileClicked = true
            }
        }

        addLog("⏳ Chờ 5s sau khi bấm Hồ sơ để kiểm tra màn hình Hồ sơ load...")
        scriptDelay(5000)

        checkAndDismissGoogleSelectAccountPopup()

        val rootNode = rootInActiveWindow
        if (rootNode == null) {
            addLog("⚠️ Cảnh báo: Không thể đọc phần tử màn hình (rootInActiveWindow == null).")
            return AccountCheckResult(false)
        }

        val followerNode = findTextViewByTextExact(rootNode, "Follower")
            ?: findNodeByTextContaining(rootNode, "Follower")
            ?: findNodeByTextContaining(rootNode, "Người theo dõi")
            ?: findNodeByTextContaining(rootNode, "follower")

        val dangNhapNode = findTextViewByTextExact(rootNode, UiTexts.DANG_NHAP_VAO_TIKTOK)
            ?: findNodeByText(rootNode, UiTexts.DANG_NHAP_VAO_TIKTOK)

        val dangKyNode = findTextViewByTextExact(rootNode, UiTexts.DANG_KY_TIKTOK)
            ?: findNodeByText(rootNode, UiTexts.DANG_KY_TIKTOK)

        addLog(" • Kiểm tra [Follower]: ${if (followerNode != null) "TÌM THẤY" else "KHÔNG TÌM THẤY"}")
        addLog(" • Kiểm tra [text='${UiTexts.DANG_NHAP_VAO_TIKTOK}']: ${if (dangNhapNode != null) "TÌM THẤY" else "KHÔNG TÌM THẤY"}")
        addLog(" • Kiểm tra [text='${UiTexts.DANG_KY_TIKTOK}']: ${if (dangKyNode != null) "TÌM THẤY" else "KHÔNG TÌM THẤY"}")

        if (followerNode != null) {
            addLog("✅ XÁC NHẬN: PHÁT HIỆN nút/thông tin [Follower] trên Hồ sơ -> App $appPackage ĐÃ ĐĂNG NHẬP SẴN TÀI KHOẢN!")
            addLog("▶ Tiến hành làm các bước tiếp theo trên Hồ sơ để lấy danh sách tài khoản đã login...")

            val (users, canAdd) = verifyLoggedInAccountsOnApp(appPackage, skipAppReset = true)
            return AccountCheckResult(isLoggedIn = true, loggedInUsernames = users, canAddMore = canAdd)
        }

        if (dangKyNode != null) {
            addLog("👉 PHÁT HIỆN màn hình '${UiTexts.DANG_KY_TIKTOK}' xuất hiện. Đang tìm nút '${UiTexts.BAN_DA_CO_TAI_KHOAN}'...")
            val alreadyHaveAccNode = findNodeByText(rootNode, UiTexts.BAN_DA_CO_TAI_KHOAN)
                ?: findNodeByTextContaining(rootNode, UiTexts.DANG_NHAP)

            if (alreadyHaveAccNode != null) {
                val (clickX, clickY) = getHumanRandomNodeClickPoint(alreadyHaveAccNode)
                if (clickX > 0 && clickY > 0) {
                    performClick(clickX, clickY)
                } else {
                    alreadyHaveAccNode.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                }
                scriptDelay(3000)
                checkAndDismissGoogleSelectAccountPopup()
            }

            addLog("❌ App $appPackage CHƯA ĐĂNG NHẬP TÀI KHOẢN.")
            return AccountCheckResult(isLoggedIn = false)
        }

        if (dangNhapNode != null) {
            addLog("👉 PHÁT HIỆN màn hình '${UiTexts.DANG_NHAP_VAO_TIKTOK}' xuất hiện.")
            addLog("❌ App $appPackage CHƯA ĐĂNG NHẬP TÀI KHOẢN.")
            return AccountCheckResult(isLoggedIn = false)
        }

        addLog("👉 Không thấy màn hình Đăng nhập/Đăng ký. Thử làm các bước mở bảng Chuyển đổi tài khoản trên màn hình...")
        val (users, canAdd) = verifyLoggedInAccountsOnApp(appPackage, skipAppReset = true)
        if (users.isNotEmpty()) {
            addLog("✅ Tìm thấy ${users.size} tài khoản đã login -> App $appPackage ĐÃ ĐĂNG NHẬP!")
            return AccountCheckResult(isLoggedIn = true, loggedInUsernames = users, canAddMore = canAdd)
        }

        addLog("❌ Không tìm thấy tài khoản đã login nào trên $appPackage.")
        return AccountCheckResult(isLoggedIn = false)
    }

    private suspend fun checkAndDismissGoogleSelectAccountPopup(): Boolean {
        val rootNode = rootInActiveWindow
        var chonTaiKhoanNode = if (rootNode != null) {
            findTextViewByTextExact(rootNode, UiTexts.CHON_TAI_KHOAN)
                ?: findNodeByText(rootNode, UiTexts.CHON_TAI_KHOAN)
                ?: findNodeByTextContaining(rootNode, UiTexts.CHON_TAI_KHOAN)
                ?: findNodeByContentDescExact(rootNode, UiTexts.CHON_TAI_KHOAN)
        } else null

        if (chonTaiKhoanNode != null) {
            addLog("👉 PHÁT HIỆN popup '${UiTexts.CHON_TAI_KHOAN}' (Google login). Thực hiện phím BACK máy để tắt...")
            updateOverlay(
                runningPackage = _overlayState.value.runningPackage,
                runningLinksInfo = "Tắt popup Google",
                statusText = "Bấm BACK tắt popup Google..."
            )

            performGlobalAction(GLOBAL_ACTION_BACK)
            scriptDelay(2000)

            val recheckRoot = rootInActiveWindow
            chonTaiKhoanNode = if (recheckRoot != null) {
                findTextViewByTextExact(recheckRoot, UiTexts.CHON_TAI_KHOAN)
                    ?: findNodeByText(recheckRoot, UiTexts.CHON_TAI_KHOAN)
                    ?: findNodeByTextContaining(recheckRoot, UiTexts.CHON_TAI_KHOAN)
                    ?: findNodeByContentDescExact(recheckRoot, UiTexts.CHON_TAI_KHOAN)
            } else null

            if (chonTaiKhoanNode != null) {
                addLog("👉 Popup '${UiTexts.CHON_TAI_KHOAN}' VẪN XUẤT HIỆN -> Thực hiện phím BACK lần 2...")
                performGlobalAction(GLOBAL_ACTION_BACK)
                scriptDelay(2000)
            } else {
                addLog("✔ Popup '${UiTexts.CHON_TAI_KHOAN}' đã tắt hoàn toàn.")
            }
            return true
        }
        return false
    }

    /**
     * Return Codes:
     *  1 = Login Success
     *  0 = Standard Login Failure
     * -1 = Rate Limit Error ("Bạn truy cập dịch vụ quá thường xuyên") -> Needs app & account switch
     */
    private suspend fun performTikTokLogin(account: AccountItem): Int {
        try {
            val serverIp = AppUtils.getServerIp(this@AutoClickService)
            val currentDeviceId = AppUtils.getDeviceId(this@AutoClickService)
            addLog("=== BẮT ĐẦU THỰC HIỆN BƯỚC ĐĂNG NHẬP: ${account.username} ===")
            updateOverlay(
                runningPackage = _overlayState.value.runningPackage,
                runningLinksInfo = "Login: ${account.username}",
                statusText = "Đang bắt đầu đăng nhập..."
            )

            if (account.username.isBlank() || account.password.isBlank()) {
                addLog("⚠️ Cảnh báo: Tài khoản ${account.username} thiếu thông tin Username hoặc Password! Bỏ qua...")
                return 0
            }

            var rootNode = rootInActiveWindow

            sweepAndClearPopups(timeoutSeconds = 3)

            addLog("▶ [KIỂM TRA 1/2]: Kiểm tra popup '${UiTexts.CHON_TAI_KHOAN}' (Google login) sau khi bấm Thêm tài khoản...")
            checkAndDismissGoogleSelectAccountPopup()
            scriptDelay(10000)
            rootNode = rootInActiveWindow
            if (rootNode != null) {
                val dangKyNode = findTextViewByTextExact(rootNode, UiTexts.DANG_KY_TIKTOK)
                    ?: findNodeByText(rootNode, UiTexts.DANG_KY_TIKTOK)
                if (dangKyNode != null) {
                    addLog("👉 Màn hình '${UiTexts.DANG_KY_TIKTOK}' đang hiển thị. Tìm phím '${UiTexts.BAN_DA_CO_TAI_KHOAN}'...")
                    val alreadyHaveAccNode = findNodeByText(rootNode, UiTexts.BAN_DA_CO_TAI_KHOAN)
                        ?: findNodeByTextContaining(rootNode, UiTexts.BAN_DA_CO_TAI_KHOAN)
                        ?: findNodeByTextContaining(rootNode, UiTexts.DANG_NHAP)

                    if (alreadyHaveAccNode != null) {
                        val (clickX, clickY) = getHumanRandomNodeClickPoint(alreadyHaveAccNode)
                        val rect = Rect().also { alreadyHaveAccNode.getBoundsInScreen(it) }

                        addLog("-> Click '${UiTexts.BAN_DA_CO_TAI_KHOAN}' tại $rect -> Tọa độ: ($clickX, $clickY)...")
                        if (clickX > 0 && clickY > 0) {
                            performClick(clickX, clickY)
                        } else {
                            alreadyHaveAccNode.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                        }

                        addLog("⏳ Chờ 3s để load màn hình Đăng nhập...")
                        scriptDelay(3000)

                        checkAndDismissGoogleSelectAccountPopup()
                    }
                }
            }

            addLog("▶ Kiểm tra màn hình '${UiTexts.DANG_NHAP_VAO_TIKTOK}'...")
            rootNode = rootInActiveWindow
            val dangNhapTitle = if (rootNode != null) {
                findTextViewByTextExact(rootNode, UiTexts.DANG_NHAP_VAO_TIKTOK)
                    ?: findNodeByText(rootNode, UiTexts.DANG_NHAP_VAO_TIKTOK)
            } else null

            if (dangNhapTitle != null) {
                addLog("✔ Xác nhận màn hình '${UiTexts.DANG_NHAP_VAO_TIKTOK}'. Chờ 2s...")
            } else {
                addLog("Thử tìm phương thức Đăng nhập...")
            }
            scriptDelay(2000)

            rootNode = rootInActiveWindow
            val usePhoneEmailNode = if (rootNode != null) {
                findNodeByContentDescExact(rootNode, "Số điện thoại/email/tên người dùng")
                    ?: findTextViewByTextExact(rootNode, "Số điện thoại/email/tên người dùng")
                    ?: findNodeByContentDescExact(rootNode, "Số điện thoại / email / tên người dùng")
                    ?: findTextViewByTextExact(rootNode, "Số điện thoại / email / tên người dùng")
                    ?: findNodeByContentDescExact(rootNode, "Sử dụng số điện thoại/email/tên người dùng")
                    ?: findTextViewByTextExact(rootNode, "Sử dụng số điện thoại/email/tên người dùng")
                    ?: findNodeByContentDescContaining(rootNode, "Số điện thoại/email/tên người dùng")
                    ?: findNodeByTextContaining(rootNode, "Số điện thoại/email/tên người dùng")
                    ?: findClickableButtonByText(rootNode, "Số điện thoại/email/tên người dùng")
            } else null

            if (usePhoneEmailNode != null) {
                var clickedSuccess = usePhoneEmailNode.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                if (!clickedSuccess) {
                    var p = usePhoneEmailNode.parent
                    while (p != null) {
                        if (p.isClickable) {
                            clickedSuccess = p.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                            if (clickedSuccess) break
                        }
                        p = p.parent
                    }
                }

                if (!clickedSuccess) {
                    val (clickX, clickY) = getHumanRandomNodeClickPoint(usePhoneEmailNode)
                    val rect = Rect().also { usePhoneEmailNode.getBoundsInScreen(it) }

                    addLog("👉 Click 'Sử dụng số điện thoại/email/tên người dùng' tại $rect -> Tọa độ: ($clickX, $clickY)...")
                    updateOverlay(
                        runningPackage = _overlayState.value.runningPackage,
                        runningLinksInfo = "Login: ${account.username}",
                        statusText = "Click Sử dụng Email/Tên người dùng..."
                    )

                    if (clickX > 0 && clickY > 0) {
                        performClick(clickX, clickY)
                    }
                } else {
                    addLog("✔ Đã click(ACTION_CLICK) nút 'Sử dụng số điện thoại/email/tên người dùng' thành công!")
                }

                addLog("⏳ Đã click. Chờ 10s để xuất hiện tab Điện thoại/Email...")
                for (s in 10 downTo 1) {
                    if (!_isRunning.value) return 0
                    updateOverlay(
                        runningPackage = _overlayState.value.runningPackage,
                        runningLinksInfo = "Login: ${account.username}",
                        statusText = "Chờ tab Điện thoại/Email (Còn ${s}s)..."
                    )
                    scriptDelay(1000)
                }
            } else {
                addLog("⚠️ Không tìm thấy nút 'Sử dụng số điện thoại/email/tên người dùng'. Tiếp tục tìm kiếm ô nhập...")
            }

            rootNode = rootInActiveWindow
            val emailTabNode = if (rootNode != null) {
                findClickableButtonByText(rootNode, "Email/tên người dùng")
                    ?: findClickableButtonByText(rootNode, "Email")
                    ?: findClickableButtonByText(rootNode, "tên người dùng")
            } else null

            if (emailTabNode != null) {
                val (clickX, clickY) = getHumanRandomNodeClickPoint(emailTabNode)
                val rect = Rect().also { emailTabNode.getBoundsInScreen(it) }

                addLog("👉 Click tab 'Email/tên người dùng' tại $rect -> Tọa độ: ($clickX, $clickY)...")
                updateOverlay(
                    runningPackage = _overlayState.value.runningPackage,
                    runningLinksInfo = "Login: ${account.username}",
                    statusText = "Click tab Email/tên người dùng..."
                )

                if (clickX > 0 && clickY > 0) {
                    performClick(clickX, clickY)
                } else {
                    emailTabNode.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                }

                addLog("⏳ Chờ 5s cho ô nhập Email hoặc TikTok ID xuất hiện...")
                for (s in 5 downTo 1) {
                    if (!_isRunning.value) return 0
                    scriptDelay(1000)
                }
            }

            addLog("▶ Đang chờ ô nhập //android.widget.EditText[@text='${UiTexts.EMAIL_HOAC_TIKTOK_ID}'] hiện lên (2s)...")
            scriptDelay(2000)

            rootNode = rootInActiveWindow
            var inputFieldNode = if (rootNode != null) {
                findEditTextByHintOrText(rootNode, UiTexts.EMAIL_HOAC_TIKTOK_ID)
                    ?: findEditTextByHintOrText(rootNode, "Email")
                    ?: findEditTextByHintOrText(rootNode, "TikTok ID")
                    ?: findFirstEditText(rootNode)
            } else null

            if (inputFieldNode == null) {
                addLog("⚠️ Chưa thấy ô nhập Email/TikTok ID. Kiểm tra lại màn hình 'Đăng nhập vào TikTok'...")
                rootNode = rootInActiveWindow
                val retryDangNhapTitle = if (rootNode != null) {
                    findNodeByText(rootNode, UiTexts.DANG_NHAP_VAO_TIKTOK)
                        ?: findNodeByTextContaining(rootNode, UiTexts.DANG_NHAP_VAO_TIKTOK)
                        ?: findClickableButtonByText(rootNode, "Sử dụng số điện thoại")
                } else null

                if (retryDangNhapTitle != null) {
                    addLog("👉 Màn hình 'Đăng nhập vào TikTok' xuất hiện -> Thao tác lại bấm nút 'Số điện thoại/email/tên người dùng'...")
                    val retryUsePhoneNode = if (rootNode != null) {
                        findNodeByContentDescExact(rootNode, "Số điện thoại/email/tên người dùng")
                            ?: findTextViewByTextExact(rootNode, "Số điện thoại/email/tên người dùng")
                            ?: findNodeByContentDescExact(rootNode, "Số điện thoại / email / tên người dùng")
                            ?: findTextViewByTextExact(rootNode, "Số điện thoại / email / tên người dùng")
                            ?: findNodeByContentDescExact(rootNode, "Sử dụng số điện thoại/email/tên người dùng")
                            ?: findTextViewByTextExact(rootNode, "Sử dụng số điện thoại/email/tên người dùng")
                            ?: findNodeByContentDescContaining(rootNode, "Số điện thoại/email/tên người dùng")
                            ?: findNodeByTextContaining(rootNode, "Số điện thoại/email/tên người dùng")
                            ?: findClickableButtonByText(rootNode, "Số điện thoại/email/tên người dùng")
                    } else null

                    if (retryUsePhoneNode != null) {
                        val (cx, cy) = getHumanRandomNodeClickPoint(retryUsePhoneNode)
                        if (cx > 0 && cy > 0) performClick(cx, cy) else retryUsePhoneNode.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                        scriptDelay(5000)
                    }

                    rootNode = rootInActiveWindow
                    val retryEmailTabNode = if (rootNode != null) {
                        findClickableButtonByText(rootNode, "Email/tên người dùng")
                            ?: findClickableButtonByText(rootNode, "Email")
                            ?: findClickableButtonByText(rootNode, "tên người dùng")
                    } else null

                    if (retryEmailTabNode != null) {
                        val (cx, cy) = getHumanRandomNodeClickPoint(retryEmailTabNode)
                        if (cx > 0 && cy > 0) performClick(cx, cy) else retryEmailTabNode.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                        scriptDelay(3000)
                    }

                    rootNode = rootInActiveWindow
                    inputFieldNode = if (rootNode != null) {
                        findEditTextByHintOrText(rootNode, UiTexts.EMAIL_HOAC_TIKTOK_ID)
                            ?: findEditTextByHintOrText(rootNode, "Email")
                            ?: findEditTextByHintOrText(rootNode, "TikTok ID")
                            ?: findFirstEditText(rootNode)
                    } else null
                }
            }

            if (inputFieldNode != null) {
                val (clickX, clickY) = getHumanRandomNodeClickPoint(inputFieldNode)
                val rect = Rect().also { inputFieldNode.getBoundsInScreen(it) }

                addLog("✔ Tìm thấy ô nhập liệu tại $rect. Click ngẫu nhiên tại ($clickX, $clickY)...")
                if (clickX > 0 && clickY > 0) {
                    performClick(clickX, clickY)
                } else {
                    inputFieldNode.performAction(AccessibilityNodeInfo.ACTION_FOCUS)
                    inputFieldNode.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                }
                scriptDelay(1000)

                addLog("-> Đang nhập username '${account.username}' vào ô Email/TikTok ID...")
                val inputSuccess = setNodeText(inputFieldNode, account.username)
                addLog("-> KẾT QUẢ NHẬP USERNAME: $inputSuccess (User: ${account.username})")
                updateOverlay(
                    runningPackage = _overlayState.value.runningPackage,
                    runningLinksInfo = "Login: ${account.username}",
                    statusText = "Đã nhập username: ${account.username}"
                )
            } else {
                addLog("❌ LỖI: Không tìm thấy ô nhập //android.widget.EditText[@text='${UiTexts.EMAIL_HOAC_TIKTOK_ID}'] sau khi thử lại!")
                return 0
            }

            addLog("⏳ Đang tìm nút '${UiTexts.TIEP_TUC}' hoặc '${UiTexts.TIEP}' sau khi nhập username...")
            scriptDelay(2000)

            rootNode = rootInActiveWindow
            val tiepTucAfterUserBtn = if (rootNode != null) {
                findClickableButtonByText(rootNode, UiTexts.TIEP_TUC)
                    ?: findClickableButtonByText(rootNode, UiTexts.TIEP)
                    ?: findNodeByText(rootNode, UiTexts.TIEP_TUC)
                    ?: findNodeByText(rootNode, UiTexts.TIEP)
                    ?: findNodeByContentDescExact(rootNode, UiTexts.TIEP_TUC)
                    ?: findNodeByContentDescExact(rootNode, UiTexts.TIEP)
            } else null

            if (tiepTucAfterUserBtn != null) {
                val (clickX, clickY) = getHumanRandomNodeClickPoint(tiepTucAfterUserBtn)
                val rect = Rect().also { tiepTucAfterUserBtn.getBoundsInScreen(it) }

                addLog("👉 Click nút '${UiTexts.TIEP_TUC}' sau khi nhập username tại $rect -> Tọa độ: ($clickX, $clickY)...")
                if (clickX > 0 && clickY > 0) {
                    performClick(clickX, clickY)
                } else {
                    tiepTucAfterUserBtn.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                }

                addLog("⏳ Đã click '${UiTexts.TIEP_TUC}'. Chờ 5s để app load tiếp màn hình Mật khẩu...")
                scriptDelay(5000)
            } else {
                addLog("⚠️ Cảnh báo: Không tìm thấy phím '${UiTexts.TIEP_TUC}' sau khi nhập username. Thử tiếp tục kiểm tra...")
            }

            addLog("⏳ Chờ 5s kiểm tra xem có thông báo '${UiTexts.TAI_KHOAN_KHONG_TON_TAI}' hay không...")
            for (s in 5 downTo 1) {
                if (!_isRunning.value) return 0
                scriptDelay(1000)
            }

            rootNode = rootInActiveWindow
            val accNotFoundNode = if (rootNode != null) {
                findNodeByText(rootNode, UiTexts.TAI_KHOAN_KHONG_TON_TAI)
                    ?: findNodeByTextContaining(rootNode, UiTexts.TAI_KHOAN_KHONG_TON_TAI)
                    ?: findNodeByTextContaining(rootNode, "không tồn tại")
            } else null

            if (accNotFoundNode != null) {
                addLog("❌ LỖI PHÁT HIỆN: [${UiTexts.TAI_KHOAN_KHONG_TON_TAI}]! Username '${account.username}' không tồn tại trên TikTok.")
                repository.updateAccountStatus(serverIp, account.username, "WRONG_USER")
                addLog("📡 [Server Report]: Cập nhật trạng thái '${account.username}' = WRONG_USER")
                updateOverlay(
                    runningPackage = _overlayState.value.runningPackage,
                    runningLinksInfo = "Lỗi Login",
                    statusText = "❌ Username ${account.username} không tồn tại!"
                )
                return 0
            } else {
                addLog("✔ Tốt! Không thấy thông báo '${UiTexts.TAI_KHOAN_KHONG_TON_TAI}'. Username '${account.username}' hợp lệ.")
            }

            addLog("⏳ Chờ 2s kiểm tra màn hình //android.widget.TextView[@text='${UiTexts.NHAP_MAT_KHAU}']...")
            scriptDelay(2000)

            rootNode = rootInActiveWindow
            val nhapMatKhauTitle = if (rootNode != null) {
                findNodeByText(rootNode, UiTexts.NHAP_MAT_KHAU) ?: findNodeByTextContaining(rootNode, UiTexts.NHAP_MAT_KHAU)
            } else null

            if (nhapMatKhauTitle != null) {
                addLog("✔ Phát hiện màn hình '${UiTexts.NHAP_MAT_KHAU}'. Chờ 2s để nhập mật khẩu...")
                scriptDelay(2000)

                rootNode = rootInActiveWindow
                val passwordInputNode = if (rootNode != null) {
                    findEditTextByHintOrText(rootNode, "Mật khẩu")
                        ?: findEditTextByHintOrText(rootNode, "Password")
                        ?: findFirstEditText(rootNode)
                } else null

                if (passwordInputNode != null) {
                    val (clickX, clickY) = getHumanRandomNodeClickPoint(passwordInputNode)
                    val rect = Rect().also { passwordInputNode.getBoundsInScreen(it) }

                    addLog("-> Nhập mật khẩu cho tài khoản ${account.username} tại $rect -> Tọa độ ($clickX, $clickY)...")
                    if (clickX > 0 && clickY > 0) {
                        performClick(clickX, clickY)
                    } else {
                        passwordInputNode.performAction(AccessibilityNodeInfo.ACTION_FOCUS)
                        passwordInputNode.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                    }
                    scriptDelay(1000)

                    setNodeText(passwordInputNode, account.password)
                    addLog("-> Đã nhập mật khẩu thành công.")
                    updateOverlay(
                        runningPackage = _overlayState.value.runningPackage,
                        runningLinksInfo = "Login: ${account.username}",
                        statusText = "Đã nhập mật khẩu..."
                    )
                } else {
                    addLog("⚠️ Không tìm thấy ô nhập Mật khẩu!")
                }

                addLog("⏳ Chờ 5s cho nút phím Tiếp tục/Đăng nhập xuất hiện...")
                scriptDelay(5000)

                rootNode = rootInActiveWindow
                val tiepTucBtn = if (rootNode != null) {
                    findClickableButtonByText(rootNode, UiTexts.TIEP_TUC)
                        ?: findClickableButtonByText(rootNode, UiTexts.TIEP)
                        ?: findClickableButtonByText(rootNode, UiTexts.DANG_NHAP)
                        ?: findNodeByText(rootNode, UiTexts.TIEP_TUC)
                        ?: findNodeByText(rootNode, UiTexts.TIEP)
                        ?: findNodeByText(rootNode, UiTexts.DANG_NHAP)
                        ?: findNodeByContentDescExact(rootNode, UiTexts.TIEP_TUC)
                        ?: findNodeByContentDescExact(rootNode, UiTexts.TIEP)
                } else null

                if (tiepTucBtn != null) {
                    val (clickX, clickY) = getHumanRandomNodeClickPoint(tiepTucBtn)
                    val rect = Rect().also { tiepTucBtn.getBoundsInScreen(it) }

                    addLog("👉 Click '${UiTexts.TIEP_TUC}' tại $rect -> Tọa độ ($clickX, $clickY)...")
                    if (clickX > 0 && clickY > 0) {
                        performClick(clickX, clickY)
                    } else {
                        tiepTucBtn.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                    }

                    addLog("⏳ Đã click '${UiTexts.TIEP_TUC}'. Chờ 5s để kiểm tra lỗi Rate Limit / Tải trang...")
                    scriptDelay(5000)

                    val postPassRoot = rootInActiveWindow
                    if (postPassRoot != null) {
                        val tooFrequentNode = findNodeByTextContaining(postPassRoot, UiTexts.QUA_THUONG_XUYEN)
                        if (tooFrequentNode != null) {
                            addLog("❌ PHÁT HIỆN LỖI RATE LIMIT: ['Bạn truy cập dịch vụ của chúng tôi quá thường xuyên.'] trên user ${account.username}!")
                            addLog("📡 [Server Report]: Cập nhật trạng thái '${account.username}' = TOO_FREQUENT")
                            repository.updateAccountStatus(serverIp, account.username, "TOO_FREQUENT")
                            updateOverlay(
                                runningPackage = _overlayState.value.runningPackage,
                                runningLinksInfo = "Bị chặn Rate Limit",
                                statusText = "❌ Bạn truy cập dịch vụ quá thường xuyên!"
                            )
                            return -1
                        }

                        val wrongPassNode = findNodeByTextContaining(postPassRoot, "Mật khẩu không đúng")
                            ?: findNodeByTextContaining(postPassRoot, "Mật khẩu sai")
                            ?: findNodeByTextContaining(postPassRoot, "Wrong password")
                            ?: findNodeByTextContaining(postPassRoot, "Incorrect password")
                        if (wrongPassNode != null) {
                            addLog("❌ PHÁT HIỆN LỖI SAI MẬT KHẨU trên user ${account.username}!")
                            addLog("📡 [Server Report]: Cập nhật trạng thái '${account.username}' = WRONG_PASS")
                            repository.updateAccountStatus(serverIp, account.username, "WRONG_PASS")
                            updateOverlay(
                                runningPackage = _overlayState.value.runningPackage,
                                runningLinksInfo = "Sai Mật Khẩu",
                                statusText = "❌ Sai mật khẩu: ${account.username}"
                            )
                            return 0
                        }
                    }
                }
            } else {
                addLog("❌ LỖI: Màn hình '${UiTexts.NHAP_MAT_KHAU}' KHÔNG XUẤT HIỆN cho user ${account.username}!")
                repository.updateAccountStatus(serverIp, account.username, "WRONG_PASS")
                addLog("📡 [Server Report]: Cập nhật trạng thái '${account.username}' = WRONG_PASS")
                return 0
            }

            if (account.twoFa.isNotBlank()) {
                var twoFaSuccess = false
                for (attempt in 1..3) {
                    if (!_isRunning.value) return 0
                    addLog("▶ [2FA - Lần $attempt/3]: Đang tạo mã 2FA trên thiết bị...")
                    updateOverlay(
                        runningPackage = _overlayState.value.runningPackage,
                        runningLinksInfo = "Login: ${account.username}",
                        statusText = "Lấy mã 2FA (Lần $attempt/3)..."
                    )

                    val token = repository.fetch2FaToken(account.twoFa)
                    if (token.isNotBlank()) {
                        addLog("✔ Đã tạo mã 2FA trên thiết bị (đã ẩn mã).")

                        rootNode = rootInActiveWindow
                        val twoFaInputNode = if (rootNode != null) findFirstEditText(rootNode) else null

                        if (twoFaInputNode != null) {
                            val (clickX, clickY) = getHumanRandomNodeClickPoint(twoFaInputNode)

                            if (clickX > 0 && clickY > 0) {
                                performClick(clickX, clickY)
                            } else {
                                twoFaInputNode.performAction(AccessibilityNodeInfo.ACTION_FOCUS)
                                twoFaInputNode.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                            }
                            scriptDelay(1000)

                            setNodeText(twoFaInputNode, token)
                            addLog("-> Đã nhập mã 2FA vào ô EditText thành công (đã ẩn mã).")
                        } else {
                            addLog("⚠️ Không tìm thấy ô EditText nhập mã 2FA!")
                        }

                        addLog("⏳ Chờ 2s cho nút Tiếp tục/Tiếp 2FA xuất hiện rồi click...")
                        scriptDelay(2000)

                        rootNode = rootInActiveWindow
                        val tiepTuc2FaBtn = if (rootNode != null) {
                            findClickableButtonByText(rootNode, UiTexts.TIEP_TUC)
                                ?: findClickableButtonByText(rootNode, UiTexts.TIEP)
                                ?: findNodeByText(rootNode, UiTexts.TIEP_TUC)
                                ?: findNodeByText(rootNode, UiTexts.TIEP)
                                ?: findNodeByContentDescExact(rootNode, UiTexts.TIEP_TUC)
                                ?: findNodeByContentDescExact(rootNode, UiTexts.TIEP)
                        } else null

                        if (tiepTuc2FaBtn != null) {
                            val (clickX, clickY) = getHumanRandomNodeClickPoint(tiepTuc2FaBtn)
                            val rect = Rect().also { tiepTuc2FaBtn.getBoundsInScreen(it) }

                            addLog("👉 Click nút '${UiTexts.TIEP_TUC}' 2FA tại $rect -> Tọa độ ($clickX, $clickY)...")
                            if (clickX > 0 && clickY > 0) {
                                performClick(clickX, clickY)
                            } else {
                                tiepTuc2FaBtn.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                            }
                        }

                        addLog("⏳ Chờ 10s kiểm tra xem có thông báo lỗi '${UiTexts.NHAP_MA_HOP_LE}' hay 'Tài khoản bị cấm' hay không...")
                        for (s in 10 downTo 1) {
                            if (!_isRunning.value) return 0
                            scriptDelay(1000)
                        }

                        rootNode = rootInActiveWindow
                        val invalidCodeNode = if (rootNode != null) {
                            findNodeByText(rootNode, UiTexts.NHAP_MA_HOP_LE)
                                ?: findNodeByTextContaining(rootNode, UiTexts.NHAP_MA_HOP_LE)
                                ?: findNodeByTextContaining(rootNode, "mã không hợp lệ")
                        } else null

                        val bannedAfter2FaNode = if (rootNode != null) {
                            findNodeByTextContaining(rootNode, "Tài khoản bị cấm")
                                ?: findNodeByTextContaining(rootNode, "Tài khoản của bạn đã bị cấm")
                                ?: findNodeByTextContaining(rootNode, "Your account was permanently banned")
                                ?: findNodeByTextContaining(rootNode, "bị cấm")
                        } else null

                        if (bannedAfter2FaNode != null) {
                            addLog("❌ PHÁT HIỆN TÀI KHOẢN BỊ CẤM ('Tài khoản bị cấm') SAU KHI NHẬP 2FA cho user ${account.username}!")
                            addLog("📡 [Server Report]: Cập nhật trạng thái '${account.username}' = DIE")
                            repository.updateAccountStatus(serverIp, account.username, "DIE")
                            updateOverlay(
                                runningPackage = _overlayState.value.runningPackage,
                                runningLinksInfo = "Tài khoản bị cấm",
                                statusText = "❌ User ${account.username} bị cấm!"
                            )
                            addLog("Đóng app ${_overlayState.value.runningPackage} và xóa dữ liệu để chuyển tài khoản tiếp theo...")
                            closeAllBackgroundApps()
                            openAppInfoAndClearData(_overlayState.value.runningPackage)
                            return 0
                        }

                        if (invalidCodeNode != null) {
                            addLog("⚠️ PHÁT HIỆN LỖI: ['${UiTexts.NHAP_MA_HOP_LE}']! Mã 2FA bị sai. Lấy lại mã (Lần $attempt/3)...")
                        } else {
                            addLog("✔ Mã 2FA hợp lệ! Không có thông báo lỗi '${UiTexts.NHAP_MA_HOP_LE}'.")
                            twoFaSuccess = true
                            break
                        }
                    } else {
                        addLog("⚠️ Không tạo được mã 2FA; kiểm tra secret và giờ hệ thống (Lần $attempt/3).")
                        scriptDelay(2000)
                    }
                }

                if (!twoFaSuccess) {
                    addLog("❌ LỖI 2FA: Đã thử 3 lần nhưng mã 2FA không hợp lệ cho tài khoản ${account.username}!")
                    repository.updateAccountStatus(serverIp, account.username, "WRONG_2FA")
                    addLog("📡 [Server Report]: Cập nhật trạng thái '${account.username}' = WRONG_2FA")
                    updateOverlay(
                        runningPackage = _overlayState.value.runningPackage,
                        runningLinksInfo = "Lỗi 2FA",
                        statusText = "❌ Lỗi 2FA cho user ${account.username}"
                    )
                    return 0
                }
            } else {
                addLog("ℹ️ Tài khoản ${account.username} KHÔNG CÓ MÃ 2FA. Bỏ qua bước 2FA!")
            }

            addLog("⏳ Kiểm tra nút '${UiTexts.HO_SO}' hoặc '${UiTexts.TRANG_CHU}' để xác nhận đăng nhập thành công...")
            scriptDelay(3000)
            rootNode = rootInActiveWindow
            val hoSoSuccessNode = if (rootNode != null) {
                findNodeByContentDescExact(rootNode, UiTexts.HO_SO)
                    ?: findTextViewByTextExact(rootNode, UiTexts.HO_SO)
                    ?: findNodeByContentDescExact(rootNode, UiTexts.TRANG_CHU)
                    ?: findTextViewByTextExact(rootNode, UiTexts.TRANG_CHU)
            } else null

            if (hoSoSuccessNode != null) {
                addLog("🎉 XÁC NHẬN: Nút Hồ sơ xuất hiện -> ĐĂNG NHẬP THÀNH CÔNG TÀI KHOẢN ${account.username}!")
                addLog("📡 [Server Report]: Ghi nhận đăng nhập thành công '${account.username}'")
                repository.recordAccountLogin(serverIp, account.username, currentDeviceId)
                repository.updateAccountStatus(serverIp, account.username, "LIVE")
                updateOverlay(
                    runningPackage = _overlayState.value.runningPackage,
                    runningLinksInfo = "Đã login: ${account.username}",
                    statusText = "🎉 Đã login: ${account.username}"
                )
                return 1
            }

            addLog("✔ Xử lý xong bước nhập liệu cho tài khoản ${account.username}.")
            addLog("📡 [Server Report]: Ghi nhận đăng nhập thành công '${account.username}'")
            repository.recordAccountLogin(serverIp, account.username, currentDeviceId)
            repository.updateAccountStatus(serverIp, account.username, "LIVE")
            return 1
        } catch (e: CancellationException) {
            addLog("ℹ️ Đăng nhập bị hủy (CancellationException).")
            throw e
        } catch (e: Throwable) {
            addLog("❌ LỖI BẤT NGỜ TRONG LOGIN: ${e.localizedMessage}")
            addLog("Logcat Stacktrace: ${e.stackTraceToString().take(300)}")
            return 0
        }
    }

    suspend fun setRemoteManual(enabled: Boolean): Boolean {
        val changed = synchronized(this) {
            val changed = manualControl != enabled
            manualControl = enabled
            changed
        }
        if (enabled) {
            pauseGate.request()
            if (changed) addLog("Web yêu cầu tạm dừng kịch bản; chờ điểm an toàn trước khi điều khiển")
            val ready = pauseGate.ready(scriptJob)
            if (ready && !pauseNotified) {
                pauseNotified = true
                statusBeforePause = _overlayState.value.statusText
                if (_isRunning.value) updateOverlay(statusText = "Tạm dừng - điều khiển tay từ web")
                addLog("Điều khiển tay đã sẵn sàng; giữ nguyên biến và vị trí kịch bản")
            }
            return ready
        }
        if (changed) {
            pauseGate.resume()
            pauseNotified = false
            if (_isRunning.value) updateOverlay(statusText = statusBeforePause)
            addLog(if (_isRunning.value) "Đã tắt điều khiển tay; tiếp tục kịch bản tại vị trí tạm dừng" else "Đã tắt điều khiển tay; không có kịch bản cần tiếp tục")
        }
        return true
    }

    private suspend fun scriptDelay(ms: Long) { pauseGate.waitMs(ms) }

    fun stopScriptExecution(reason: String = "unknown") {
        scriptJob?.cancel()
        scriptJob = null
        _isRunning.value = false

        val callerTrace = Throwable().stackTrace.take(4).joinToString("\n") { element ->
            "   at ${element.className}.${element.methodName}(${element.fileName}:${element.lineNumber})"
        }
        addLog("🛑 Đã dừng kịch bản. Lý do: $reason\nStack trace:\n$callerTrace")

        serviceScope.launch(Dispatchers.Main) {
            removeOverlay()
        }
    }

    fun setOverlayCaptureHidden(hidden: Boolean) {
        overlayView?.visibility = if (hidden) android.view.View.INVISIBLE else android.view.View.VISIBLE
    }

    fun updateOverlay(
        runningPackage: String? = null,
        runningLinksInfo: String? = null,
        statusText: String? = null,
        currentScript: ScriptType? = null
    ) {
        val isDevUnlocked = AppUtils.isDevModeUnlocked(this@AutoClickService)
        _overlayState.value = _overlayState.value.copy(
            runningPackage = runningPackage ?: _overlayState.value.runningPackage,
            runningLinksInfo = runningLinksInfo ?: _overlayState.value.runningLinksInfo,
            statusText = statusText ?: _overlayState.value.statusText,
            currentScript = currentScript ?: _overlayState.value.currentScript,
            isDevModeUnlocked = isDevUnlocked
        )
    }

    private fun showOverlay() {
        if (overlayView != null) return

        windowManager = getSystemService(WINDOW_SERVICE) as WindowManager
        val lifecycleOwner = ServiceLifecycleOwner()
        serviceLifecycleOwner = lifecycleOwner

        val savedX = AppUtils.getOverlayX(this)
        val savedY = AppUtils.getOverlayY(this)

        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY
            } else {
                @Suppress("DEPRECATION")
                WindowManager.LayoutParams.TYPE_PHONE
            },
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                    WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = savedX
            y = savedY
        }

        val composeView = ComposeView(this).apply {
            setViewTreeLifecycleOwner(lifecycleOwner)
            setViewTreeViewModelStoreOwner(lifecycleOwner)
            setViewTreeSavedStateRegistryOwner(lifecycleOwner)
            setContent {
                val state by _overlayState.collectAsState()
                OverlayComposable(
                    state = state,
                    onToggleMinimize = {
                        _overlayState.value = _overlayState.value.copy(
                            isMinimized = !_overlayState.value.isMinimized
                        )
                    },
                    onCloseClick = {
                        stopScriptExecution("Overlay Close Button clicked")
                    },
                    onScriptSelect = { newScript ->
                        switchScript(newScript)
                    },
                    onDrag = { dx, dy ->
                        params.x += dx.toInt()
                        params.y += dy.toInt()
                        try {
                            windowManager?.updateViewLayout(overlayView, params)
                            AppUtils.saveOverlayPosition(this@AutoClickService, params.x, params.y)
                        } catch (_: Exception) {
                        }
                    }
                )
            }
        }

        attachDragListener(composeView, params)

        try {
            windowManager?.addView(composeView, params)
            overlayView = composeView
        } catch (e: Exception) {
            addLog("Lỗi hiển thị overlay: ${e.localizedMessage}")
        }
    }

    private fun removeOverlay() {
        overlayView?.let { view ->
            try {
                windowManager?.removeView(view)
            } catch (_: Exception) {
            }
            overlayView = null
        }
        serviceLifecycleOwner?.onDestroy()
        serviceLifecycleOwner = null
    }

    private fun attachDragListener(view: View, params: WindowManager.LayoutParams) {
        var initialX = 0
        var initialY = 0
        var initialTouchX = 0f
        var initialTouchY = 0f

        view.setOnTouchListener { _, event ->
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    initialX = params.x
                    initialY = params.y
                    initialTouchX = event.rawX
                    initialTouchY = event.rawY
                    false
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (event.rawX - initialTouchX).toInt()
                    val dy = (event.rawY - initialTouchY).toInt()
                    if (Math.abs(dx) > 12 || Math.abs(dy) > 12) {
                        params.x = initialX + dx
                        params.y = initialY + dy
                        windowManager?.updateViewLayout(view, params)
                        AppUtils.saveOverlayPosition(this@AutoClickService, params.x, params.y)
                        true
                    } else {
                        false
                    }
                }
                MotionEvent.ACTION_UP -> {
                    AppUtils.saveOverlayPosition(this@AutoClickService, params.x, params.y)
                    false
                }
                else -> false
            }
        }
    }

    fun performClick(x: Float, y: Float, durationMs: Long = 50L) {
        val safeX = x.coerceAtLeast(0f)
        val safeY = y.coerceAtLeast(0f)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            try {
                val path = Path().apply {
                    moveTo(safeX, safeY)
                }
                val stroke = GestureDescription.StrokeDescription(path, 0, durationMs)
                val gesture = GestureDescription.Builder().addStroke(stroke).build()

                dispatchGesture(gesture, object : GestureResultCallback() {
                    override fun onCompleted(gestureDescription: GestureDescription?) {
                        super.onCompleted(gestureDescription)
                    }

                    override fun onCancelled(gestureDescription: GestureDescription?) {
                        super.onCancelled(gestureDescription)
                    }
                }, null)
            } catch (e: Exception) {
                addLog("Lỗi Gesture Click tại ($safeX, $safeY): ${e.localizedMessage}")
            }
        }
    }

    fun performSwipe(startX: Float, startY: Float, endX: Float, endY: Float, durationMs: Long = 300) {
        val safeStartX = startX.coerceAtLeast(0f)
        val safeStartY = startY.coerceAtLeast(0f)
        val safeEndX = endX.coerceAtLeast(0f)
        val safeEndY = endY.coerceAtLeast(0f)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            try {
                val path = Path().apply {
                    moveTo(safeStartX, safeStartY)
                    lineTo(safeEndX, safeEndY)
                }
                val stroke = GestureDescription.StrokeDescription(path, 0, durationMs)
                val gesture = GestureDescription.Builder().addStroke(stroke).build()

                dispatchGesture(gesture, object : GestureResultCallback() {
                    override fun onCompleted(gestureDescription: GestureDescription?) {
                        super.onCompleted(gestureDescription)
                    }

                    override fun onCancelled(gestureDescription: GestureDescription?) {
                        super.onCancelled(gestureDescription)
                    }
                }, null)
            } catch (e: Exception) {
                addLog("Lỗi Gesture Swipe ($safeStartX,$safeStartY)->($safeEndX,$safeEndY): ${e.localizedMessage}")
            }
        }
    }

    companion object {
        private const val CHANNEL_ID = "auto_click_service_channel"
        private const val NOTIFICATION_ID = 1001

        var instance: AutoClickService? = null
            private set

        private val _isServiceConnected = MutableStateFlow(false)
        val isServiceConnected: StateFlow<Boolean> = _isServiceConnected.asStateFlow()

        private val _isRunning = MutableStateFlow(false)
        val isRunning: StateFlow<Boolean> = _isRunning.asStateFlow()

        private val _logs = MutableStateFlow<List<String>>(emptyList())
        fun removeServerResponseLogs() {
            _logs.value = _logs.value.filterNot { it.contains("Response Server [") }
        }
        val logs: StateFlow<List<String>> = _logs.asStateFlow()

        fun addLog(message: String) {
            val timeStamp = SimpleDateFormat("HH:mm:ss", Locale.getDefault()).format(Date())
            val safeMessage = com.example.xem_video.engine.LiveDiagnostics.redact(message)
            val formattedMsg = "[$timeStamp] $safeMessage"
            com.example.xem_video.engine.LiveDiagnostics.emit(safeMessage, _isRunning.value, _isServiceConnected.value)
            _logs.update { current ->
                (current + formattedMsg).takeLast(500)
            }
        }

        fun clearLogs() {
            _logs.value = emptyList()
        }

        fun startScript() {
            instance?.startScriptExecution() ?: addLog("Lỗi: Dịch vụ Accessibility chưa được bật!")
        }

        fun stopScript(reason: String = "unknown") {
            instance?.stopScriptExecution(reason) ?: run {
                _isRunning.value = false
                addLog("🛑 Dừng kịch bản (Instance null). Lý do: $reason")
            }
        }
    }
}
