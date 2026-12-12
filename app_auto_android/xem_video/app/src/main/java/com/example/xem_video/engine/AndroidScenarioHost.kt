package com.example.xem_video.engine

import android.accessibilityservice.AccessibilityService
import android.content.ComponentName
import android.content.Intent
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import com.example.xem_video.network.DeviceRepository
import com.example.xem_video.util.AppUtils
import com.example.xem_video.service.AutoClickService
import com.example.xem_video.network.ProxyVpnService
import okhttp3.OkHttpClient

class AndroidScenarioHost(private val service: AccessibilityService): ScenarioHost {
    override suspend fun loadScenario(idOrName: String): FlowDocument {
        if (!AppUtils.isDevModeUnlocked(service)) {
            val assigned = DeviceRepository().getDeviceConfig(AppUtils.getServerIp(service), AppUtils.getDeviceId(service))
            if (assigned.status != "success" || !assigned.scenario.isAssigned || assigned.scenario.useAppDefault ||
                (assigned.scenario.id != idOrName && assigned.scenario.name != idOrName)) {
                throw ActionException("Chế độ thường chỉ chạy kịch bản web gán cho máy; dùng hàm con nội bộ thay vì gọi kịch bản khác")
            }
            return FlowParser.parseJson(assigned.scenario.document ?: throw ActionException("Kịch bản được gán thiếu document"))
        }
        val cached=AppUtils.getCachedScenarios(service)
        var item=cached.singleOrNull { it.id==idOrName || it.name==idOrName }
        if(item==null) {
            val result=DeviceRepository().fetchFullScenarios(AppUtils.getServerIp(service), developerMode = AppUtils.isDevModeUnlocked(service))
            if(result.status!="success") throw ActionException("Không tải được kịch bản con")
            AppUtils.saveCachedScenarios(service,result.data)
            item=result.data.singleOrNull { it.id==idOrName || it.name==idOrName }
        }
        return FlowParser.parseJson(item?.document ?: throw ActionException("Không tìm thấy kịch bản: "+idOrName))
    }
    override suspend fun execute(node: FlowNode,config: Map<String,Any>,context: ExecutionContext): CardResult {
        // Existing UI engine expects Number; convert only numeric input fields, never text/JSON.
        fun numbers(map: Map<String,Any>): Map<String,Any> = map.mapValues { (k,v) ->
            when {
                k in setOf("waitBefore","waitAfter","extract","sampleJson") -> v
                v is Map<*,*> -> { @Suppress("UNCHECKED_CAST") numbers(v as Map<String,Any>) }
                k in setOf("timeoutMs","durationMs","holdMs","min","max","maxScrolls") -> ScenarioValues.integer(v,k)
                else -> v
            }
        }
        val cfg=numbers(config)
        when(node.type) {
            "TAP" -> AutomationEngine.executeTap(cfg,service)
            "SWIPE" -> AutomationEngine.executeSwipe(cfg,service)
            "TYPE_TEXT" -> AutomationEngine.executeTypeText(cfg,service,context)
            "ELEMENT_EXISTS" -> return CardResult(if(AutomationEngine.executeElementExists(cfg,service)) "TRUE" else "FALSE")
            "GET_ELEMENT_TEXT" -> {
                val value=AutomationEngine.executeGetElementText(cfg + ("returnAll" to (cfg["resultMode"]=="all")),service)
                context.variables[ScenarioValues.target(cfg["targetVar"])]=value
            }
            "SCROLL_UNTIL" -> return CardResult(if(AutomationEngine.executeScrollUntil(cfg,service)) "THAY" else "KHONG_THAY")
            "KEY_BACK","KEY_HOME","KEY_APP_SWITCH" -> AutomationEngine.executeGlobalKey(node.type,service)
            "LAUNCH_APP" -> withContext(Dispatchers.Main) {
                val plan = LaunchActions.plan(cfg)
                val intent = LaunchActions.intent(plan)
                if (intent == null) AutomationEngine.executeLaunchApp(plan.packageName, service)
                else try { service.startActivity(intent) }
                catch (_: android.content.ActivityNotFoundException) { throw ActionException("Ứng dụng chưa cài hoặc không hỗ trợ Deeplink/Activity đã nhập") }
                catch (_: SecurityException) { throw ActionException("Android từ chối mở Deeplink/Activity đã nhập") }
            }
            "GET_FOREGROUND_PACKAGE" -> {
                val pkg=service.rootInActiveWindow?.packageName?.toString()?.takeIf { it!=service.packageName }
                    ?: service.windows.mapNotNull { it.root?.packageName?.toString() }.firstOrNull { it!=service.packageName }
                    ?: throw ActionException("Không đọc được package đang hiển thị")
                context.variables[ScenarioValues.target(cfg["targetVar"])]=pkg
            }
            "CLEAR_APP_DATA","CLEAR_APP_CACHE","KILL_APP","KILL_ALL_APPS" -> UiSystemActions.execute(node.type,cfg,service)
            "ADB_COMMAND" -> {
                // App UID only. Accessibility does not grant shell/root permissions.
                AutomationEngine.executeShellCommand(cfg["command"]?.toString() ?: throw ActionException("Thiếu command"))
            }
            "OVERLAY" -> {
                val auto=service as? AutoClickService ?: throw ActionException("Overlay service không hoạt động")
                auto.updateOverlay(cfg["linePackage"]?.toString()?.takeIf { it.isNotBlank() },cfg["lineVideoCount"]?.toString()?.takeIf { it.isNotBlank() },cfg["lineStatus"]?.toString()?.takeIf { it.isNotBlank() })
            }
            "AI_OCR","TEMPLATE_MATCH","CHECK_PIXEL" -> VisionActions.execute(node.type,cfg,service)
            "HTTP_REQUEST" -> return ScenarioHttp.execute(config,context,ProxyVpnService.httpClient())
            "SET_PROXY" -> return ProxyVpnService.configure(service,config)
            "CLEAR_PROXY" -> ProxyVpnService.clear(service)
            else -> throw ActionException("Card chưa có executor: "+node.type)
        }
        return CardResult()
    }
}
