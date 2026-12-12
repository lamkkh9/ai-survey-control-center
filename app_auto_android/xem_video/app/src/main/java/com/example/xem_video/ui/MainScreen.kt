package com.example.xem_video.ui

import android.widget.Toast
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.example.xem_video.network.ScenarioItem
import com.example.xem_video.util.ScriptType
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.xem_video.MainViewModel
import com.example.xem_video.ServerStatus
import com.example.xem_video.network.AccountItem
import com.example.xem_video.network.DeviceSettings
import com.example.xem_video.util.AppUtils
import com.example.xem_video.service.AutoClickService
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MainScreen(
    viewModel: MainViewModel = viewModel(),
    onImportTemplate: () -> Unit = {},
    onCapturePermission: () -> Unit = {},
    onRemoteMonitor: () -> Unit = {}
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val uiState by viewModel.uiState.collectAsState()
    val clipboardManager = LocalClipboardManager.current
    val sharing by com.example.xem_video.network.RemoteMonitorState.sharing.collectAsState()
    val monitorRequested by com.example.xem_video.network.RemoteMonitorState.requested.collectAsState()
    LaunchedEffect(uiState.serverIp, uiState.deviceId) {
        val monitor = com.example.xem_video.network.RemoteMonitorClient()
        while (isActive) {
            if (!AutoClickService.isServiceConnected.value && uiState.deviceId.isNotBlank()) {
                try { monitor.poll(context.applicationContext) } catch (_: Exception) {}
            }
            delay(5000)
        }
    }
    val scrollState = rememberScrollState()

    val developerGesture = remember { com.example.xem_video.util.DeveloperUnlockGesture() }

    val handleStatusCardClick = {
        val currentTime = System.currentTimeMillis()
        if (developerGesture.tap(currentTime)) {
            val isNowUnlocked = !uiState.isDevModeUnlocked
            viewModel.setDevModeUnlocked(context, isNowUnlocked)
            if (isNowUnlocked) {
                Toast.makeText(context, "🎉 Đã mở chức năng chọn kịch bản (Dev Mode)!", Toast.LENGTH_SHORT).show()
            } else {
                Toast.makeText(context, "Đã ẩn chức năng chọn kịch bản (Dev Mode)", Toast.LENGTH_SHORT).show()
            }
        } else if (developerGesture.count >= 4) {
            val remaining = 9 - developerGesture.count
            Toast.makeText(context, "Còn $remaining lần bấm nữa để mở chọn kịch bản (Dev Mode)", Toast.LENGTH_SHORT).show()
        }
    }

    // Reload system & server data on creation and resume
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                viewModel.initSystemAndServer(context)
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        // Header Left: App Name "Máy đào tiền"
                        Text(
                            text = "Máy đào tiền",
                            fontWeight = FontWeight.Bold,
                            fontSize = 20.sp,
                            color = MaterialTheme.colorScheme.onPrimary
                        )

                        // Header Right: Accessibility Status
                        AccessibilityStatusBadge(
                            isEnabled = uiState.isAccessibilityEnabled,
                            onClick = {
                                AppUtils.openAccessibilitySettings(context)
                            }
                        )
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.primary
                )
            )
        },
        bottomBar = {
            // Bottom Action Buttons
            BottomControlBar(
                isRunning = uiState.isRunning,
                onStartClick = { viewModel.startAutoClick(context) },
                onStopClick = { viewModel.stopAutoClick() },
                onLogsClick = { viewModel.toggleLogsSheet(true) }
            )
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .padding(innerPadding)
                .fillMaxSize()
                .verticalScroll(scrollState)
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {

            // Server IP Config Bar
            ServerIpConfigBar(
                serverIp = uiState.serverIp,
                onEditClick = { viewModel.toggleServerIpDialog(true) }
            )

            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Theo dõi realtime trên web", fontWeight = FontWeight.Bold)
                    Text(if (sharing) "Đang chia sẻ màn hình và log qua Internet" else if (monitorRequested) "Web đang yêu cầu chia sẻ. Bấm bên dưới rồi đồng ý trên hộp thoại Android." else "Cho phép web xem màn hình và log của máy này. Không cần USB.", fontSize = 12.sp)
                    if (sharing) {
                        OutlinedButton(onClick = { context.startService(android.content.Intent(context, com.example.xem_video.service.ScreenCaptureService::class.java).setAction("STOP")) }) { Text("Dừng chia sẻ") }
                    } else Button(onClick = onRemoteMonitor) { Text("Cho phép chia sẻ màn hình") }
                }
            }

            // Alert for First Time Registration - Attach Accounts Notice
            if (uiState.showRegistrationWebAlert) {
                RegistrationWebNoticeCard(
                    onReloadConfig = { viewModel.fetchDeviceConfig(context) }
                )
            }

            // Script Execution Status Banner
            ExecutionStatusCard(
                scenarioName = if (uiState.isDevModeUnlocked) uiState.dynamicScenarios.find { it.id == uiState.selectedScenarioId }?.name ?: uiState.selectedScript.displayName else uiState.assignedScenarioName,
                isRunning = uiState.isRunning,
                selectedScript = uiState.selectedScript,
                isDevModeUnlocked = uiState.isDevModeUnlocked,
                onClick = handleStatusCardClick
            )

            // Developer Mode & Script Selection Section
            if (uiState.isDevModeUnlocked) DevModeCard(
                isDevModeUnlocked = uiState.isDevModeUnlocked,
                onDevModeToggle = { enabled ->
                    viewModel.setDevModeUnlocked(context, enabled)
                },
                selectedScript = uiState.selectedScript,
                onSelectScript = { script ->
                    viewModel.selectScript(context, script)
                },
                surfFeedDurationSeconds = uiState.surfFeedDurationSeconds,
                onSurfFeedDurationChange = { duration ->
                    viewModel.saveSurfFeedDuration(context, duration)
                },
                dynamicScenarios = uiState.dynamicScenarios,
                selectedScenarioId = uiState.selectedScenarioId,
                onSelectScenario = { scenarioId ->
                    viewModel.selectDynamicScenario(context, scenarioId)
                },
                onRefreshScenarios = {
                    viewModel.fetchScenariosList(context)
                }
            )

            // Main Info Cards Section
            Card(
                modifier = Modifier.fillMaxWidth(),
                elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    // 1. Trạng thái kết nối server
                    ServerStatusRow(
                        status = uiState.serverConnectionStatus,
                        isLoading = uiState.isLoadingNetwork,
                        onRefresh = {
                            if (!uiState.isRegisteredLocally) {
                                viewModel.registerDevice(context)
                            } else {
                                viewModel.fetchDeviceConfig(context)
                            }
                        }
                    )

                    HorizontalDivider()

                    // 2. ID thiết bị, Tên máy & Pin
                    DeviceInfoRow(
                        deviceId = uiState.deviceId,
                        deviceName = uiState.deviceName,
                        battery = uiState.battery,
                        onCopy = {
                            clipboardManager.setText(AnnotatedString(uiState.deviceId))
                            Toast.makeText(context, "Đã sao chép ID thiết bị", Toast.LENGTH_SHORT).show()
                        }
                    )

                    HorizontalDivider()

                    // 3. Số tài khoản được gắn với máy
                    AccountsLinkedRow(
                        totalAccounts = uiState.totalAccounts,
                        accounts = uiState.accounts
                    )

                    HorizontalDivider()

                    // 4. Cấu hình kịch bản từ server
                    SettingsRow(settings = uiState.settings)

                    HorizontalDivider()

                    // 5. App Tiktok phát hiện & Tích chọn chạy
                    TikTokAppsRow(
                        tiktokApps = uiState.installedTikTokApps,
                        selectedApps = uiState.selectedTikTokApps,
                        onToggleApp = { pkgName -> viewModel.toggleTikTokAppSelection(context, pkgName) }
                    )
                }
            }

            // Accessibility Warning Card if service disabled
            if (!uiState.isAccessibilityEnabled) {
                AccessibilityWarningCard(
                    onClickEnable = { AppUtils.openAccessibilitySettings(context) }
                )
            }
        }
    }

    // Modal Logs Sheet
    if (uiState.showLogsSheet) {
        LogsBottomSheet(
            logs = uiState.logs,
            showServerResponseSetting = uiState.isDevModeUnlocked,
            serverResponseLoggingEnabled = uiState.serverResponseLoggingEnabled,
            onServerResponseLoggingChange = { viewModel.setServerResponseLogging(context, it) },
            onDismiss = { viewModel.toggleLogsSheet(false) },
            onClear = { viewModel.clearLogs() }
        )
    }

    // Dialog for changing Server IP
    if (uiState.showServerIpDialog) {
        ServerIpEditDialog(
            currentIp = uiState.serverIp,
            currentKey = com.example.xem_video.network.BackendAccess.key(),
            onDismiss = { viewModel.toggleServerIpDialog(false) },
            onSave = { newIp, key ->
                com.example.xem_video.network.BackendAccess.save(key)
                viewModel.saveServerIp(context, newIp)
            }
        )
    }
}

@Composable
fun AccessibilityStatusBadge(
    isEnabled: Boolean,
    onClick: () -> Unit
) {
    Surface(
        modifier = Modifier
            .clip(RoundedCornerShape(16.dp))
            .clickable { onClick() },
        color = if (isEnabled) Color(0xFF2E7D32) else Color(0xFFD32F2F)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(8.dp)
                    .clip(CircleShape)
                    .background(Color.White)
            )
            Text(
                text = if (isEnabled) "Accessibility ON" else "Accessibility OFF",
                color = Color.White,
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold
            )
        }
    }
}

@Composable
fun ServerIpConfigBar(
    serverIp: String,
    onEditClick: () -> Unit
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column {
                Text("Địa chỉ Server API:", fontSize = 11.sp, color = Color.Gray)
                Text(
                    text = " $serverIp ",
                    fontWeight = FontWeight.Bold,
                    fontSize = 13.sp,
                    fontFamily = FontFamily.Monospace
                )
            }
            TextButton(onClick = onEditClick) {
                Text("Đổi Server IP", fontSize = 12.sp)
            }
        }
    }
}

@Composable
fun RegistrationWebNoticeCard(onReloadConfig: () -> Unit) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = Color(0xFFFFF8E1)),
        border = BorderStroke(1.dp, Color(0xFFFFB300))
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Text(
                text = "🎉 Đăng ký thiết bị thành công!",
                fontWeight = FontWeight.Bold,
                color = Color(0xFFE65100),
                fontSize = 15.sp
            )
            Text(
                text = "Vui lòng mở Web Dashboard để GẮN TÀI KHOẢN (acc) vào máy này. Sau khi gắn xong, nhấn nút dưới đây để tải về cấu hình tài khoản.",
                fontSize = 12.sp,
                color = Color(0xFF5D4037)
            )
            Button(
                onClick = onReloadConfig,
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFFF8F00)),
                modifier = Modifier.align(Alignment.End)
            ) {
                Text("Tải lại cấu hình (Lấy Acc)", fontSize = 12.sp, color = Color.White)
            }
        }
    }
}

@Composable
fun ExecutionStatusCard(
    scenarioName: String,
    isRunning: Boolean,
    selectedScript: ScriptType,
    isDevModeUnlocked: Boolean,
    onClick: () -> Unit
) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onClick() },
        colors = CardDefaults.cardColors(
            containerColor = if (isRunning) Color(0xFFE8F5E9) else Color(0xFFECEFF1)
        ),
        border = BorderStroke(
            width = 1.dp,
            color = if (isRunning) Color(0xFF4CAF50) else Color(0xFF90A4AE)
        )
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text(
                        text = "Trạng thái kịch bản",
                        fontSize = 12.sp,
                        color = Color.Gray
                    )
                    if (isDevModeUnlocked) {
                        Surface(
                            color = MaterialTheme.colorScheme.primary.copy(alpha = 0.2f),
                            shape = RoundedCornerShape(4.dp)
                        ) {
                            Text(
                                text = "DEV",
                                fontSize = 9.sp,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.padding(horizontal = 4.dp, vertical = 1.dp)
                            )
                        }
                    }
                }
                Text(
                    text = if (isRunning) "ĐANG CHẠY KỊCH BẢN" else "ĐANG DỪNG",
                    fontWeight = FontWeight.Bold,
                    fontSize = 16.sp,
                    color = if (isRunning) Color(0xFF2E7D32) else Color(0xFF37474F)
                )
                run {
                    Text(
                        text = "${if (isDevModeUnlocked) "Developer" else "Web chọn"}: $scenarioName",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.padding(top = 2.dp)
                    )
                }
            }

            Box(
                modifier = Modifier
                    .size(12.dp)
                    .clip(CircleShape)
                    .background(if (isRunning) Color(0xFF4CAF50) else Color(0xFF78909C))
            )
        }
    }
}

@Composable
fun DevModeCard(
    isDevModeUnlocked: Boolean,
    onDevModeToggle: (Boolean) -> Unit,
    selectedScript: ScriptType,
    onSelectScript: (ScriptType) -> Unit,
    surfFeedDurationSeconds: Int,
    onSurfFeedDurationChange: (Int) -> Unit,
    dynamicScenarios: List<ScenarioItem> = emptyList(),
    selectedScenarioId: String = "",
    onSelectScenario: (String) -> Unit = {},
    onRefreshScenarios: () -> Unit = {}
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
        border = BorderStroke(1.dp, if (isDevModeUnlocked) MaterialTheme.colorScheme.primary.copy(alpha = 0.5f) else Color.Transparent)
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "🛠️ Chế độ Developer (Dev Mode)",
                    fontWeight = FontWeight.Bold,
                    fontSize = 14.sp,
                    color = if (isDevModeUnlocked) MaterialTheme.colorScheme.primary else Color.Unspecified
                )

                Switch(
                    checked = isDevModeUnlocked,
                    onCheckedChange = { onDevModeToggle(it) }
                )
            }

            AnimatedVisibility(visible = isDevModeUnlocked) {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        text = "Chọn kịch bản làm việc cần thực hiện:",
                        fontSize = 11.sp,
                        color = Color.Gray
                    )

                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        ScriptType.entries.forEach { script ->
                            val isSelected = (script == selectedScript && selectedScenarioId.isBlank())
                            Card(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable {
                                        onSelectScenario("")
                                        onSelectScript(script)
                                    },
                                colors = CardDefaults.cardColors(
                                    containerColor = if (isSelected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface
                                ),
                                border = BorderStroke(
                                    width = if (isSelected) 1.5.dp else 0.5.dp,
                                    color = if (isSelected) MaterialTheme.colorScheme.primary else Color.LightGray
                                )
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = 8.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    RadioButton(
                                        selected = isSelected,
                                        onClick = {
                                            onSelectScenario("")
                                            onSelectScript(script)
                                        }
                                    )
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Column {
                                        Text(
                                            text = script.displayName,
                                            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                                            fontSize = 13.sp,
                                            color = if (isSelected) MaterialTheme.colorScheme.primary else Color.Unspecified
                                        )
                                        Text(
                                            text = script.description,
                                            fontSize = 11.sp,
                                            color = Color.Gray
                                        )
                                    }
                                }
                            }
                        }
                    }

                    // Danh sách Kịch bản Tự động hóa từ Server (/api/v1/scenario/list-full)
                    if (dynamicScenarios.isNotEmpty()) {
                        HorizontalDivider(modifier = Modifier.padding(vertical = 4.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "📋 Kịch bản Tự động hóa từ Server (${dynamicScenarios.size}):",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.primary
                            )
                            TextButton(onClick = onRefreshScenarios) {
                                Text("🔄 Tải lại", fontSize = 11.sp)
                            }
                        }

                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            dynamicScenarios.forEach { scenario ->
                                val isSelected = (selectedScenarioId == scenario.id)
                                Card(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable { onSelectScenario(scenario.id) },
                                    colors = CardDefaults.cardColors(
                                        containerColor = if (isSelected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface
                                    ),
                                    border = BorderStroke(
                                        width = if (isSelected) 1.5.dp else 0.5.dp,
                                        color = if (isSelected) MaterialTheme.colorScheme.primary else Color.LightGray
                                    )
                                ) {
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(horizontal = 8.dp, vertical = 10.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        RadioButton(
                                            selected = isSelected,
                                            onClick = { onSelectScenario(scenario.id) }
                                        )
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Column {
                                            Text(
                                                text = scenario.name,
                                                fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                                                fontSize = 13.sp,
                                                color = if (isSelected) MaterialTheme.colorScheme.primary else Color.Unspecified
                                            )
                                            Text(
                                                text = "ID: ${scenario.id}${if (scenario.updatedAt.isNotBlank()) " • Cập nhật: ${scenario.updatedAt}" else ""}",
                                                fontSize = 11.sp,
                                                color = Color.Gray
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // Show countdown duration input box ONLY when selectedScript == ScriptType.SURF_FEED
                    AnimatedVisibility(visible = selectedScript == ScriptType.SURF_FEED && selectedScenarioId.isBlank()) {
                        Column(
                            modifier = Modifier.padding(top = 4.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text(
                                text = "⏱️ Tổng thời gian lướt Feed mỗi app (giây):",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.primary
                            )
                            var durationText by remember(surfFeedDurationSeconds) { mutableStateOf(surfFeedDurationSeconds.toString()) }
                            OutlinedTextField(
                                value = durationText,
                                onValueChange = { newText ->
                                    durationText = newText
                                    val sec = newText.toIntOrNull()
                                    if (sec != null && sec > 0) {
                                        onSurfFeedDurationChange(sec)
                                    }
                                },
                                label = { Text("Đếm ngược số giây (mặc định 300s)") },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun ServerStatusRow(
    status: ServerStatus,
    isLoading: Boolean,
    onRefresh: () -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = "Trạng thái kết nối server",
                fontSize = 13.sp,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                modifier = Modifier.padding(top = 2.dp)
            ) {
                if (isLoading) {
                    CircularProgressIndicator(modifier = Modifier.size(12.dp), strokeWidth = 2.dp)
                } else {
                    Box(
                        modifier = Modifier
                            .size(10.dp)
                            .clip(CircleShape)
                            .background(
                                when (status) {
                                    ServerStatus.CONNECTED -> Color(0xFF4CAF50)
                                    ServerStatus.CONNECTING -> Color(0xFFFF9800)
                                    ServerStatus.DISCONNECTED -> Color(0xFFF44336)
                                }
                            )
                    )
                }
                Text(
                    text = if (isLoading) "Đang kết nối..." else status.label,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 15.sp,
                    color = when (status) {
                        ServerStatus.CONNECTED -> Color(0xFF2E7D32)
                        ServerStatus.CONNECTING -> Color(0xFFE65100)
                        ServerStatus.DISCONNECTED -> Color(0xFFC62828)
                    }
                )
            }
        }

        TextButton(onClick = onRefresh, enabled = !isLoading) {
            Text("Lấy cấu hình", fontSize = 12.sp)
        }
    }
}

@Composable
fun DeviceInfoRow(
    deviceId: String,
    deviceName: String,
    battery: Int,
    onCopy: () -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = "ID thiết bị",
                fontSize = 13.sp,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Text(
                text = deviceId.ifEmpty { "DEV_01" },
                fontWeight = FontWeight.Bold,
                fontFamily = FontFamily.Monospace,
                fontSize = 15.sp,
                color = MaterialTheme.colorScheme.primary,
                modifier = Modifier.padding(top = 2.dp)
            )
            Text(
                text = "Tên: $deviceName | Pin: $battery%",
                fontSize = 12.sp,
                color = Color.Gray,
                modifier = Modifier.padding(top = 2.dp)
            )
        }

        TextButton(onClick = onCopy) {
            Text("Sao chép ID", fontSize = 12.sp)
        }
    }
}

@Composable
fun AccountsLinkedRow(
    totalAccounts: Int,
    accounts: List<AccountItem>
) {
    var isExpanded by remember { mutableStateOf(false) }

    Column(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clickable { isExpanded = !isExpanded },
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Số tài khoản được gắn với máy",
                    fontSize = 13.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = "$totalAccounts tài khoản",
                    fontWeight = FontWeight.Bold,
                    fontSize = 15.sp,
                    color = if (totalAccounts > 0) Color(0xFF2E7D32) else Color.Red,
                    modifier = Modifier.padding(top = 2.dp)
                )
            }

            if (accounts.isNotEmpty()) {
                TextButton(onClick = { isExpanded = !isExpanded }) {
                    Text(
                        text = if (isExpanded) "Thu gọn" else "Xem Acc (${accounts.size})",
                        fontSize = 12.sp
                    )
                }
            }
        }

        AnimatedVisibility(visible = isExpanded && accounts.isNotEmpty()) {
            Column(
                modifier = Modifier
                    .padding(top = 8.dp)
                    .fillMaxWidth()
                    .background(Color.White.copy(alpha = 0.6f), RoundedCornerShape(8.dp))
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                accounts.forEachIndexed { index, acc ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            text = "${index + 1}. ${acc.username}",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Medium
                        )
                        Text(
                            text = acc.status,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (acc.status == "LIVE") Color(0xFF2E7D32) else Color.Red
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun SettingsRow(settings: DeviceSettings) {
    var isExpanded by remember { mutableStateOf(false) }

    Column(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clickable { isExpanded = !isExpanded },
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Cấu hình kịch bản",
                    fontSize = 13.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = "Thời gian xem: ${settings.watchTimeMin}s - ${settings.watchTimeMax}s",
                    fontWeight = FontWeight.Medium,
                    fontSize = 13.sp,
                    modifier = Modifier.padding(top = 2.dp)
                )
            }

            TextButton(onClick = { isExpanded = !isExpanded }) {
                Text(
                    text = if (isExpanded) "Thu gọn" else "Chi tiết",
                    fontSize = 12.sp
                )
            }
        }

        AnimatedVisibility(visible = isExpanded) {
            Column(
                modifier = Modifier
                    .padding(top = 8.dp)
                    .fillMaxWidth()
                    .background(Color.White.copy(alpha = 0.6f), RoundedCornerShape(8.dp))
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Text("• Delay mở link: ${settings.openLinkDelay}s", fontSize = 12.sp)
                Text("• Delay tải video: ${settings.videoLoadDelay}s", fontSize = 12.sp)
                Text("• Số video xem trước khi nghỉ: ${settings.viewsBeforeRest}", fontSize = 12.sp)
                Text("• Thời gian nghỉ: ${settings.restTimeMinutes} phút", fontSize = 12.sp)
                Text("• Max lượt xem mỗi video: ${settings.maxViewsPerVideo}", fontSize = 12.sp)
            }
        }
    }
}

@Composable
fun TikTokAppsRow(
    tiktokApps: List<String>,
    selectedApps: Set<String>,
    onToggleApp: (String) -> Unit
) {
    var isExpanded by remember { mutableStateOf(true) }

    Column(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clickable { isExpanded = !isExpanded },
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Tích chọn app TikTok để chạy",
                    fontSize = 13.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = "${selectedApps.size}/${tiktokApps.size} app đã chọn",
                    fontWeight = FontWeight.Bold,
                    fontSize = 15.sp,
                    color = if (selectedApps.isNotEmpty()) Color(0xFF2E7D32) else Color.Red,
                    modifier = Modifier.padding(top = 2.dp)
                )
            }

            if (tiktokApps.isNotEmpty()) {
                TextButton(onClick = { isExpanded = !isExpanded }) {
                    Text(
                        text = if (isExpanded) "Thu gọn" else "Danh sách",
                        fontSize = 12.sp
                    )
                }
            }
        }

        AnimatedVisibility(visible = isExpanded && tiktokApps.isNotEmpty()) {
            Column(
                modifier = Modifier
                    .padding(top = 8.dp)
                    .fillMaxWidth()
                    .background(Color.White.copy(alpha = 0.6f), RoundedCornerShape(8.dp))
                    .padding(8.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                tiktokApps.forEach { appString ->
                    val pkgName = AppUtils.extractPackageName(appString)
                    val isChecked = selectedApps.contains(pkgName)

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { onToggleApp(pkgName) }
                            .padding(vertical = 2.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Checkbox(
                            checked = isChecked,
                            onCheckedChange = { onToggleApp(pkgName) }
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(
                            text = appString,
                            fontSize = 12.sp,
                            fontWeight = if (isChecked) FontWeight.SemiBold else FontWeight.Normal,
                            color = if (isChecked) Color.Black else Color.Gray
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun AccessibilityWarningCard(onClickEnable: () -> Unit) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = Color(0xFFFFEBEE)),
        border = BorderStroke(1.dp, Color(0xFFEF9A9A))
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Text(
                text = "⚠️ Quyền Accessibility chưa được kích hoạt",
                fontWeight = FontWeight.Bold,
                color = Color(0xFFC62828),
                fontSize = 14.sp
            )
            Text(
                text = "Ứng dụng cần quyền Accessibility Service để thực hiện tự động click và thao tác kịch bản. Vui lòng bật quyền trong Cài đặt.",
                fontSize = 12.sp,
                color = Color(0xFFB71C1C)
            )
            Button(
                onClick = onClickEnable,
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFD32F2F)),
                modifier = Modifier.align(Alignment.End)
            ) {
                Text("Bật Accessibility Service ngay", fontSize = 12.sp, color = Color.White)
            }
        }
    }
}

@Composable
fun BottomControlBar(
    isRunning: Boolean,
    onStartClick: () -> Unit,
    onStopClick: () -> Unit,
    onLogsClick: () -> Unit
) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shadowElevation = 8.dp,
        color = MaterialTheme.colorScheme.surface
    ) {
        Row(
            modifier = Modifier
                .padding(16.dp)
                .fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            // Nút Bắt đầu
            Button(
                onClick = onStartClick,
                enabled = !isRunning,
                colors = ButtonDefaults.buttonColors(
                    containerColor = Color(0xFF2E7D32),
                    disabledContainerColor = Color(0xFFA5D6A7)
                ),
                modifier = Modifier
                    .weight(1f)
                    .height(48.dp),
                shape = RoundedCornerShape(8.dp)
            ) {
                Text("Bắt đầu", fontWeight = FontWeight.Bold)
            }

            // Nút Kết thúc
            Button(
                onClick = onStopClick,
                enabled = isRunning,
                colors = ButtonDefaults.buttonColors(
                    containerColor = Color(0xFFC62828),
                    disabledContainerColor = Color(0xFFEF9A9A)
                ),
                modifier = Modifier
                    .weight(1f)
                    .height(48.dp),
                shape = RoundedCornerShape(8.dp)
            ) {
                Text("Kết thúc", fontWeight = FontWeight.Bold)
            }

            // Nút Logs
            OutlinedButton(
                onClick = onLogsClick,
                modifier = Modifier
                    .weight(1f)
                    .height(48.dp),
                shape = RoundedCornerShape(8.dp)
            ) {
                Text("Logs", fontWeight = FontWeight.Bold)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LogsBottomSheet(
    logs: List<String>,
    onDismiss: () -> Unit,
    onClear: () -> Unit,
    showServerResponseSetting: Boolean = false,
    serverResponseLoggingEnabled: Boolean = false,
    onServerResponseLoggingChange: (Boolean) -> Unit = {}
) {
    val sheetState = rememberModalBottomSheetState()
    val listState = rememberLazyListState()
    val clipboardManager = LocalClipboardManager.current
    val context = LocalContext.current

    LaunchedEffect(logs.size) {
        if (logs.isNotEmpty()) {
            listState.animateScrollToItem(logs.size - 1)
        }
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 8.dp)
                .height(420.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Nhật ký (Logs)",
                    fontWeight = FontWeight.Bold,
                    fontSize = 16.sp
                )

                Row {
                    TextButton(
                        onClick = {
                            if (logs.isNotEmpty()) {
                                clipboardManager.setText(AnnotatedString(logs.joinToString("\n")))
                                Toast.makeText(context, "Đã sao chép tất cả Logs!", Toast.LENGTH_SHORT).show()
                            }
                        }
                    ) {
                        Text("Sao chép Logs", fontSize = 12.sp)
                    }

                    TextButton(onClick = onClear) {
                        Text("Xóa Logs", color = Color.Red, fontSize = 12.sp)
                    }

                    TextButton(onClick = onDismiss) {
                        Text("Đóng", fontSize = 12.sp)
                    }
                }
            }

            if (showServerResponseSetting) {
                Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Ghi log phản hồi server", modifier = Modifier.weight(1f), fontSize = 14.sp)
                    Switch(checked = serverResponseLoggingEnabled, onCheckedChange = onServerResponseLoggingChange)
                }
            }
            Spacer(modifier = Modifier.height(8.dp))

            if (logs.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(16.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text("Chưa có nhật ký ghi nhận.", color = Color.Gray, fontSize = 14.sp)
                }
            } else {
                LazyColumn(
                    state = listState,
                    modifier = Modifier
                        .fillMaxSize()
                        .background(Color(0xFF1E1E1E), RoundedCornerShape(8.dp))
                        .padding(12.dp)
                ) {
                    items(logs) { log ->
                        Text(
                            text = log,
                            color = Color(0xFF00FF66),
                            fontFamily = FontFamily.Monospace,
                            fontSize = 12.sp,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable {
                                    clipboardManager.setText(AnnotatedString(log))
                                    Toast.makeText(context, "Đã sao chép dòng log!", Toast.LENGTH_SHORT).show()
                                }
                                .padding(vertical = 2.dp)
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun ServerIpEditDialog(
    currentIp: String,
    currentKey: String = "",
    onDismiss: () -> Unit,
    onSave: (String, String) -> Unit
) {
    var ipText by remember { mutableStateOf(currentIp) }
    var keyText by remember { mutableStateOf(currentKey) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Cấu hình IP Server", fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Nhập địa chỉ IP Server (Ví dụ: ${AppUtils.DEFAULT_SERVER_IP})", fontSize = 12.sp)
                OutlinedTextField(
                    value = ipText,
                    onValueChange = { ipText = it },
                    label = { Text("IP:Port") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = keyText,
                    onValueChange = { keyText = it },
                    label = { Text("Khóa thiết bị (DEVICE_API_KEY)") },
                    visualTransformation = androidx.compose.ui.text.input.PasswordVisualTransformation(),
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        },
        confirmButton = {
            Button(onClick = { onSave(ipText, keyText) }) {
                Text("Lưu & Kết nối lại")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Hủy")
            }
        }
    )
}
