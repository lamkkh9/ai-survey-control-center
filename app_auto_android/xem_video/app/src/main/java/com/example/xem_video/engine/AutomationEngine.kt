package com.example.xem_video.engine

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.Context
import android.content.Intent
import android.graphics.Path
import android.graphics.Rect
import android.os.Build
import android.os.Bundle
import android.view.accessibility.AccessibilityNodeInfo
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import okhttp3.Headers.Companion.toHeaders
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.util.concurrent.TimeUnit

/**
 * Custom Exception thrown when an automation action fails.
 */
class ActionException(message: String, cause: Throwable? = null) : Exception(message, cause)

/**
 * Execution Context holding dynamic variables during script runtime.
 */
class ExecutionContext(
    val variables: MutableMap<String, Any> = mutableMapOf(),
    val loopCounters: MutableMap<String, Int> = mutableMapOf(),
    val declaredVariables: MutableSet<String> = mutableSetOf()
)

/**
 * HTTP Response Data Class.
 */
data class HttpResponse(
    val statusCode: Int,
    val body: String,
    val isSuccessful: Boolean
)

/**
 * Engine containing Kotlin execution functions for No-Code Automation Cards.
 */
object AutomationEngine {

    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(10, TimeUnit.SECONDS)
        .build()

    // =========================================================================
    // 1. NHÓM TƯƠNG TÁC MÀN HÌNH (GIAO DIỆN)
    // =========================================================================

    /**
     * Action TAP (Bấm)
     * Config parameters:
     *  - locator: String hoặc Map { id, text, desc, xpath }
     *  - coordPoint: Map { x, y } hoặc List [x, y]
     *  - coordArea: Map { x1, y1, x2, y2 } hoặc List [x1, y1, x2, y2]
     *  - tapKind: "single", "double", "hold" (default: "single")
     *  - holdDurationMs: Long (default: 1000ms)
     */
    suspend fun executeTap(
        config: Map<String, Any>,
        service: AccessibilityService
    ): Boolean = withContext(Dispatchers.Default) {
        val target = config["target"]?.toString()?.lowercase()?.trim() ?: ""
        val tapKind = config["tapKind"]?.toString()?.lowercase() ?: "single"
        val holdMs = (config["holdMs"] as? Number)?.toLong()
            ?: (config["holdDurationMs"] as? Number)?.toLong()
            ?: config["holdMs"]?.toString()?.toLongOrNull()
            ?: 1000L

        val areaObj = config["area"] ?: config["coordArea"]
        val pointDirect = config["point"] ?: config["coordPoint"]
        val locatorObj = config["locator"]

        when {
            target == "coordarea" || target == "area" -> {
                val areaCoords = parseArea(areaObj)
                if (areaCoords != null) {
                    val (x1, y1, x2, y2) = areaCoords
                    val minX = minOf(x1, x2)
                    val maxX = maxOf(x1, x2)
                    val minY = minOf(y1, y2)
                    val maxY = maxOf(y1, y2)

                    val clickX = minX + (Math.random().toFloat() * (maxX - minX))
                    val clickY = minY + (Math.random().toFloat() * (maxY - minY))

                    performTapAtPoint(service, clickX, clickY, tapKind, holdMs)
                } else {
                    // Fallback to point
                    val pointCoords = parsePoint(pointDirect)
                    if (pointCoords != null) {
                        val (x, y) = pointCoords
                        performTapAtPoint(service, x, y, tapKind, holdMs)
                    } else {
                        throw ActionException("TAP Error: Target is coordArea but area is invalid: $areaObj")
                    }
                }
            }

            target == "coordpoint" || target == "point" -> {
                val pointCoords = parsePoint(pointDirect)
                    ?: throw ActionException("TAP Error: Target is coordPoint but point is invalid: $pointDirect")
                val (x, y) = pointCoords
                performTapAtPoint(service, x, y, tapKind, holdMs)
            }

            target == "element" -> {
                val loc = locatorObj
                    ?: throw ActionException("TAP Error: Target is element but locator is missing")
                val root = service.rootInActiveWindow
                val node = (if (root == null) null else findAllNodesByLocator(root, loc).firstOrNull { isVisibleTapTarget(it) })
                    ?: throw ActionException("TAP Error: Element not found for locator: $loc")

                val (clickX, clickY) = getHumanRandomNodeClickPoint(node, allowParentFallback = false)
                performTapAtPoint(service, clickX, clickY, tapKind, holdMs)
            }

            else -> {
                // If target is missing or unrecognized, try area -> point -> element as fallback
                val areaCoords = parseArea(areaObj)
                val pointCoords = parsePoint(pointDirect)

                when {
                    areaCoords != null -> {
                        val (x1, y1, x2, y2) = areaCoords
                        val minX = minOf(x1, x2)
                        val maxX = maxOf(x1, x2)
                        val minY = minOf(y1, y2)
                        val maxY = maxOf(y1, y2)

                        val clickX = minX + (Math.random().toFloat() * (maxX - minX))
                        val clickY = minY + (Math.random().toFloat() * (maxY - minY))

                        performTapAtPoint(service, clickX, clickY, tapKind, holdMs)
                    }
                    pointCoords != null -> {
                        val (x, y) = pointCoords
                        performTapAtPoint(service, x, y, tapKind, holdMs)
                    }
                    locatorObj != null -> {
                        val node = getNodesFromAllWindows(service, locatorObj).firstOrNull()
                            ?: throw ActionException("TAP Error: Element not found for locator: $locatorObj")

                        val (clickX, clickY) = getHumanRandomNodeClickPoint(node)
                        performTapAtPoint(service, clickX, clickY, tapKind, holdMs)
                    }
                    else -> throw ActionException("TAP Error: Config must contain target, area, point, or locator")
                }
            }
        }
        return@withContext true
    }

    /**
     * Action SWIPE (Vuốt)
     * Config parameters:
     *  - mode: "simple", "custom", "random" (default: "simple")
     *  - direction: "UP" ("LÊN"), "DOWN" ("XUỐNG"), "LEFT" ("TRÁI"), "RIGHT" ("PHẢI")
     *  - durationMs: Long (default: 350ms)
     *  - Custom mode coordinates: startX, startY, endX, endY
     */
    suspend fun executeSwipe(
        config: Map<String, Any>,
        service: AccessibilityService
    ): Boolean = withContext(Dispatchers.Default) {
        val mode = config["mode"]?.toString()?.lowercase() ?: "simple"
        val dir = config["direction"]?.toString()?.uppercase() ?: "UP"
        val durationMs = (config["durationMs"] as? Number)?.toLong() ?: 350L

        val displayMetrics = service.resources.displayMetrics
        val width = displayMetrics.widthPixels.toFloat()
        val height = displayMetrics.heightPixels.toFloat()

        val safeMarginX = width * 0.08f
        val safeMarginY = height * 0.08f

        var startX: Float
        var startY: Float
        var endX: Float
        var endY: Float

        when (mode) {
            "random" -> {
                val points=MotionGeometry.random(width,height,dir.lowercase())
                startX=points.startX; startY=points.startY; endX=points.endX; endY=points.endY
            }
            "custom" -> {
                @Suppress("UNCHECKED_CAST")
                val fromMap = config["from"] as? Map<String, Any>
                @Suppress("UNCHECKED_CAST")
                val toMap = config["to"] as? Map<String, Any>

                val parseCoord: (Any?, Any?) -> Float? = { direct, objectProp ->
                    (direct as? Number)?.toFloat()
                        ?: direct?.toString()?.toFloatOrNull()
                        ?: (objectProp as? Number)?.toFloat()
                        ?: objectProp?.toString()?.toFloatOrNull()
                }

                startX = parseCoord(config["startX"], fromMap?.get("x"))
                    ?: throw ActionException("SWIPE Custom Error: Missing startX / from.x")
                startY = parseCoord(config["startY"], fromMap?.get("y"))
                    ?: throw ActionException("SWIPE Custom Error: Missing startY / from.y")
                endX = parseCoord(config["endX"], toMap?.get("x"))
                    ?: throw ActionException("SWIPE Custom Error: Missing endX / to.x")
                endY = parseCoord(config["endY"], toMap?.get("y"))
                    ?: throw ActionException("SWIPE Custom Error: Missing endY / to.y")
            }
            else -> { // "simple"
                val swipeLengthY = height * (2f / 3f)
                val swipeLengthX = width * (2f / 3f)

                when (dir) {
                    "UP", "LÊN" -> {
                        startX = width * 0.50f
                        startY = height * 0.75f
                        endX = width * 0.50f
                        endY = (startY - swipeLengthY).coerceAtLeast(safeMarginY)
                    }
                    "DOWN", "XUỐNG" -> {
                        startX = width * 0.50f
                        startY = height * 0.25f
                        endX = width * 0.50f
                        endY = (startY + swipeLengthY).coerceAtMost(height - safeMarginY)
                    }
                    "LEFT", "TRÁI" -> {
                        startX = width * 0.80f
                        startY = height * 0.50f
                        endX = (startX - swipeLengthX).coerceAtLeast(safeMarginX)
                        endY = height * 0.50f
                    }
                    "RIGHT", "PHẢI" -> {
                        startX = width * 0.20f
                        startY = height * 0.50f
                        endX = (startX + swipeLengthX).coerceAtMost(width - safeMarginX)
                        endY = height * 0.50f
                    }
                    else -> throw ActionException("SWIPE Error: Invalid direction: $dir")
                }
            }
        }

        performGestureSwipe(service, startX, startY, endX, endY, durationMs)
        return@withContext true
    }

    /**
     * Action TYPE_TEXT (Nhập chữ)
     * Config parameters:
     *  - text: String (Nội dung nhập)
     *  - doClear: Boolean (xóa trước nhập sau, default: true)
     *  - inputMode: "paste" (nhập 1 lần) hoặc "type" (gõ từng ký tự)
     *  - typeTime: Map { min, max } thời gian delay gõ từng chữ (ms)
     *  - locator: Locator tìm ô EditText (optional)
     */
    suspend fun executeTypeText(
        config: Map<String, Any>,
        service: AccessibilityService,
        context: ExecutionContext = ExecutionContext()
    ): Boolean = withContext(Dispatchers.Default) {
        val rawText = config["text"]?.toString() ?: ""
        val text = rawText
        val doClear = (config["doClear"] as? Boolean) ?: true
        val inputMode = config["inputMode"]?.toString()?.lowercase() ?: "paste"
        val locator = config["locator"]

        @Suppress("UNCHECKED_CAST")
        val typeTimeMap = config["typeTime"] as? Map<String, Any>
        val minDelay = (typeTimeMap?.get("min") as? Number)?.toLong() ?: 50L
        val maxDelay = (typeTimeMap?.get("max") as? Number)?.toLong() ?: 150L
        if(config["doType"]!=false) require(minDelay in 0..60000 && (inputMode=="paste" || maxDelay in minDelay..60000)) { "Thời gian nhập không hợp lệ" }

        val targetNode = if (locator != null) {
            getNodesFromAllWindows(service, locator).firstOrNull()
        } else {
            val root = service.rootInActiveWindow
            root?.let { findFirstEditText(it) ?: it.findFocus(AccessibilityNodeInfo.FOCUS_INPUT) }
        } ?: throw ActionException("TYPE_TEXT Error: Input element not found")

        if (doClear) {
            clearNodeText(targetNode)
            delay(100)
        }

        if(config["doType"] == false) return@withContext true
        if (inputMode == "type" || inputMode == "char") {
            val (cx, cy) = getHumanRandomNodeClickPoint(targetNode)
            if (cx > 0 && cy > 0) {
                performTapAtPoint(service, cx, cy, "single", 50)
                delay(150)
            }

            var currentContent = if(doClear) "" else targetNode.text?.toString().orEmpty()
            for (char in text) {
                currentContent += char
                val args = Bundle().apply {
                    putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, currentContent)
                }
                if(!targetNode.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)) throw ActionException("Android từ chối nhập ký tự")

                val delayMs = if (minDelay >= maxDelay) minDelay else (minDelay..maxDelay).random()
                delay(delayMs)
            }
        } else { // "paste" / one-shot
            val args = Bundle().apply {
                putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, (if(doClear) "" else targetNode.text?.toString().orEmpty()) + text)
            }
            val success = targetNode.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
            if (!success) {
                throw ActionException("TYPE_TEXT Error: Failed to set text on node")
            }
            delay(minDelay)
        }

        return@withContext true
    }

    /**
     * Action ELEMENT_EXISTS (Quét UI kiểm tra tồn tại)
     * Config parameters:
     *  - locator: String hoặc Map { id, text, desc, xpath }
     *  - timeoutMs: Long (default: 5000ms)
     *  - scanIntervalMs: Long (default: 500ms)
     */
    suspend fun executeElementExists(
        config: Map<String, Any>,
        service: AccessibilityService
    ): Boolean = withContext(Dispatchers.Default) {
        val locator = config["locator"]
            ?: throw ActionException("ELEMENT_EXISTS Error: Missing locator in config")
        val timeoutMs = (config["timeoutMs"] as? Number)?.toLong() ?: 5000L
        val scanIntervalMs = (config["scanIntervalMs"] as? Number)?.toLong() ?: 500L

        val startTime = System.currentTimeMillis()
        while (System.currentTimeMillis() - startTime < timeoutMs) {
            val root = service.rootInActiveWindow
            if (root != null) {
                val found = findAllNodesByLocator(root, locator).firstOrNull { it.isVisibleToUser }
                if (found != null) return@withContext true
            }
            delay(scanIntervalMs)
        }
        return@withContext false
    }

    /**
     * Action GET_ELEMENT_TEXT (Lấy chuỗi văn bản của element)
     * Config parameters:
     *  - locator: String hoặc Map { id, text, desc, xpath }
     *  - timeoutMs: Long (default: 5000ms)
     *  - scanIntervalMs: Long (default: 500ms)
     */
    private val reservedExactUiTexts = setOf(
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

    private fun isReservedUiText(txt: String): Boolean {
        val clean = txt.trim().lowercase()
        if (clean.isBlank()) return true
        // Chỉ so khớp chính xác cụm từ hệ thống để tránh lọc nhầm dữ liệu người dùng
        return reservedExactUiTexts.contains(clean)
    }

    private fun extractDeepText(node: AccessibilityNodeInfo?): String {
        if (node == null) return ""
        val txt = node.text?.toString()?.trim()
        if (!txt.isNullOrBlank()) return txt
        val desc = node.contentDescription?.toString()?.trim()
        if (!desc.isNullOrBlank()) return desc
        
        for (i in 0 until node.childCount) {
            val child = node.getChild(i) ?: continue
            val childTxt = extractDeepText(child)
            if (childTxt.isNotBlank()) return childTxt
        }
        return ""
    }

    suspend fun executeGetElementText(
        config: Map<String, Any>,
        service: AccessibilityService
    ): String = readElementText(config) { locator -> getNodesFromAllWindows(service, locator) }

    /** Same polling/extraction for service windows and the device regression fixture. */
    internal suspend fun readElementText(
        config: Map<String, Any>,
        findMatches: (Any) -> List<AccessibilityNodeInfo>
    ): String = withContext(Dispatchers.Default) {
        val rawLocator = config["locator"]
            ?: if (config.containsKey("kind") || config.containsKey("value") || config.containsKey("className") || config.containsKey("class") || config.containsKey("xpath") || config.containsKey("id") || config.containsKey("resourceId") || config.containsKey("resourceIdPattern")) config
            else throw ActionException("GET_ELEMENT_TEXT Error: Missing locator in config")

        // Kế thừa className/class/kind/value từ config vào locator map nếu locator map chưa có
        val locator = if (rawLocator is Map<*, *>) {
            val mutableLoc = rawLocator.toMutableMap()
            if (!mutableLoc.containsKey("className") && !mutableLoc.containsKey("class")) {
                val c = config["className"] ?: config["class"]
                if (c != null) mutableLoc["className"] = c
            }
            if (!mutableLoc.containsKey("kind") && config.containsKey("kind")) {
                mutableLoc["kind"] = config["kind"]!!
            }
            if (!mutableLoc.containsKey("value") && config.containsKey("value")) {
                mutableLoc["value"] = config["value"]!!
            }
            mutableLoc
        } else rawLocator
        
        // Hỗ trợ cả kiểu Number lẫn String từ Web/JSON
        val timeoutMs = (config["timeoutMs"] as? Number)?.toLong()
            ?: config["timeoutMs"]?.toString()?.toLongOrNull()
            ?: 5000L
        val scanIntervalMs = (config["scanIntervalMs"] as? Number)?.toLong()
            ?: config["scanIntervalMs"]?.toString()?.toLongOrNull()
            ?: 500L
        
        val resultMode = config["resultMode"]?.toString()?.lowercase()
        val returnAllStr = config["returnAll"]?.toString() 
            ?: config["isMultiple"]?.toString() 
            ?: config["multiple"]?.toString()
        
        // resultMode từ Web ("first" / "all") có độ ưu tiên cao nhất
        val returnAll = when {
            resultMode == "all" -> true
            resultMode == "first" -> false
            returnAllStr != null -> returnAllStr.equals("true", ignoreCase = true)
            else -> false
        }

        val excludeReserved = config["excludeReserved"]?.toString()?.equals("true", ignoreCase = true) == true ||
                config["filterSystemText"]?.toString()?.equals("true", ignoreCase = true) == true

        fun processCandidateNode(node: AccessibilityNodeInfo): String? {
            val rawTxt = extractDeepText(node).ifBlank {
                node.text?.toString() ?: node.contentDescription?.toString() ?: ""
            }.trim()

            // Chỉ lọc từ hệ thống nếu người dùng chủ động bật excludeReserved / filterSystemText
            if (excludeReserved && isReservedUiText(rawTxt)) return null

            return rawTxt
        }

        val startTime = System.currentTimeMillis()
        while (System.currentTimeMillis() - startTime < timeoutMs) {
            val candidates = mutableListOf<String>()
            val nodes = findMatches(locator)

            if (nodes.isNotEmpty()) {
                nodes.forEach { node ->
                    val txt = processCandidateNode(node)
                    if (txt != null) {
                        candidates.add(txt)
                    }
                }
            }

            if (candidates.isNotEmpty()) {
                return@withContext if (returnAll) {
                    org.json.JSONArray(candidates).toString()
                } else {
                    candidates.first()
                }
            }

            delay(scanIntervalMs)
        }
        throw ActionException("GET_ELEMENT_TEXT Error: Element timeout after $timeoutMs ms for locator: $locator")
    }

    /**
     * Action SCROLL_UNTIL (Vuốt màn hình cho đến khi phần tử xuất hiện)
     * Config parameters:
     *  - locator: String hoặc Map { id, text, desc, xpath }
     *  - direction: "UP", "DOWN", "LEFT", "RIGHT"
     *  - maxSwipes: Int (số lần vuốt tối đa, default: 5)
     *  - durationMs: Long (default: 350ms)
     *  - scanIntervalMs: Long (default: 500ms)
     */
    suspend fun executeScrollUntil(
        config: Map<String, Any>,
        service: AccessibilityService
    ): Boolean = withContext(Dispatchers.Default) {
        val locator = config["locator"]
            ?: throw ActionException("SCROLL_UNTIL Error: Missing locator in config")
        val dir = config["direction"]?.toString()?.uppercase() ?: "UP"
        val maxSwipes = (config["maxSwipes"] as? Number)?.toInt()
            ?: (config["maxScrolls"] as? Number)?.toInt()
            ?: config["maxSwipes"]?.toString()?.toIntOrNull()
            ?: config["maxScrolls"]?.toString()?.toIntOrNull()
            ?: 5
        val durationMs = (config["durationMs"] as? Number)?.toLong() ?: 350L
        val scanIntervalMs = (config["scanIntervalMs"] as? Number)?.toLong() ?: 500L

        for (i in 0..maxSwipes) {
            // Kiểm tra trước khi vuốt (lần 0) hoặc sau khi vuốt
            val root = service.rootInActiveWindow
            if (root != null) {
                val found = findNodeByLocator(root, locator)
                if (found != null) {
                    return@withContext true
                }
            }

            if (i < maxSwipes) {
                // Thực hiện vuốt
                executeSwipe(mapOf("mode" to "random","direction" to dir,"durationMs" to durationMs),service)
                delay(scanIntervalMs)
            }
        }

        return@withContext false
    }

    // =========================================================================
    // 2. NHÓM PHÍM & HỆ THỐNG
    // =========================================================================

    /**
     * Phím phím Hệ thống: KEY_BACK, KEY_HOME, KEY_APP_SWITCH
     */
    suspend fun executeGlobalKey(
        actionName: String,
        service: AccessibilityService
    ): Boolean = withContext(Dispatchers.Default) {
        val globalAction = when (actionName.uppercase()) {
            "KEY_BACK", "BACK" -> AccessibilityService.GLOBAL_ACTION_BACK
            "KEY_HOME", "HOME" -> AccessibilityService.GLOBAL_ACTION_HOME
            "KEY_APP_SWITCH", "RECENTS", "APP_SWITCH" -> AccessibilityService.GLOBAL_ACTION_RECENTS
            else -> throw ActionException("GLOBAL_KEY Error: Unsupported key action: $actionName")
        }

        val success = service.performGlobalAction(globalAction)
        if (!success) {
            throw ActionException("GLOBAL_KEY Error: Failed to perform action $actionName")
        }
        return@withContext true
    }

    /**
     * LAUNCH_APP: Mở ứng dụng theo Package Name
     */
    suspend fun executeLaunchApp(
        packageName: String,
        context: Context
    ): Boolean = withContext(Dispatchers.Default) {
        try {
            val launchIntent = context.packageManager.getLaunchIntentForPackage(packageName)
                ?: throw ActionException("LAUNCH_APP Error: Intent not found for package $packageName")
            launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(launchIntent)
            return@withContext true
        } catch (e: Exception) {
            throw ActionException("LAUNCH_APP Error: Failed to launch $packageName", e)
        }
    }

    /**
     * KILL_APP: Buộc dừng ứng dụng (Force Stop)
     */
    suspend fun executeKillApp(packageName: String): Boolean = withContext(Dispatchers.IO) {
        executeShellCommand("am force-stop $packageName")
        return@withContext true
    }

    /**
     * CLEAR_APP_DATA: Xóa dữ liệu ứng dụng
     */
    suspend fun executeClearAppData(packageName: String): Boolean = withContext(Dispatchers.IO) {
        executeShellCommand("pm clear $packageName")
        return@withContext true
    }

    /**
     * ADB_COMMAND: Chạy lệnh Shell / ADB
     */
    suspend fun executeShellCommand(cmd: String): String = withContext(Dispatchers.IO) {
        require(cmd.isNotBlank()) { "Command rỗng" }
        // Accessibility is not an ADB shell identity. Reject privileged operations explicitly.
        if(Regex("(?i)(^|[;&|\\s])(su|adb|pm|am|settings|svc|input|cmd)([\\s]|$)").containsMatchIn(cmd))
            throw ActionException("ADB_COMMAND cần quyền shell; cấu hình chỉ Accessibility không cấp quyền này")
        val process = ProcessBuilder("/system/bin/sh","-c",cmd).redirectErrorStream(true).start()
        val output = java.io.ByteArrayOutputStream()
        val reader = java.util.concurrent.Executors.newSingleThreadExecutor()
        val read = reader.submit {
            process.inputStream.use { stream ->
                val buffer=ByteArray(4096)
                while(true) {
                    val count=stream.read(buffer); if(count<0) break
                    if(output.size()+count>1024*1024) { process.destroyForcibly(); throw ActionException("Output shell quá lớn") }
                    output.write(buffer,0,count)
                }
            }
        }
        try {
            if(!process.waitFor(15,TimeUnit.SECONDS)) throw ActionException("Command vượt 15 giây")
            read.get(2,TimeUnit.SECONDS)
            if(process.exitValue()!=0) throw ActionException("Command thất bại, exit="+process.exitValue()+"; chỉ có quyền UID ứng dụng")
            output.toString("UTF-8").trim()
        } finally { process.destroyForcibly(); reader.shutdownNow() }
    }

    // =========================================================================
    // 3. NHÓM LOGIC & DỮ LIỆU
    // =========================================================================

    /**
     * Action FILTER_LIST (Lọc & Xử lý Danh sách / JSON Array)
     */
    suspend fun executeFilterList(
        config: Map<String, Any>,
        context: ExecutionContext = ExecutionContext()
    ): Pair<Boolean, String> = withContext(Dispatchers.Default) {
        val rawSource = config["source"]?.toString() ?: ""
        val sourceResolved = resolveValue(rawSource, context).trim()

        val targetVar = config["targetVar"]?.toString()
            ?: config["saveToVar"]?.toString()
            ?: config["varName"]?.toString()
            ?: throw ActionException("FILTER_LIST Error: Missing targetVar in config")

        val countVar = config["countVar"]?.toString()?.trim() ?: ""
        val mode = config["mode"]?.toString()?.lowercase()?.trim() ?: "blacklist"
        val outputFormat = config["outputFormat"]?.toString()?.lowercase()?.trim() ?: "jsonArray"

        val cleanTrim = (config["cleanTrim"] as? Boolean)
            ?: config["cleanTrim"]?.toString()?.equals("false", ignoreCase = true)?.not()
            ?: true

        val removeEmpty = (config["removeEmpty"] as? Boolean)
            ?: config["removeEmpty"]?.toString()?.equals("false", ignoreCase = true)?.not()
            ?: true

        val unique = (config["unique"] as? Boolean)
            ?: config["unique"]?.toString()?.equals("false", ignoreCase = true)?.not()
            ?: true

        val minLengthStr = config["minLength"]?.toString()?.trim() ?: ""
        val minLength = minLengthStr.toIntOrNull()

        // 2. Chuyển source thành List<String> (hỗ trợ cả JSON Array lẫn text nhiều dòng)
        val rawItems = mutableListOf<String>()
        if (sourceResolved.startsWith("[") && sourceResolved.endsWith("]")) {
            try {
                val jsonArr = org.json.JSONArray(sourceResolved)
                for (i in 0 until jsonArr.length()) {
                    rawItems.add(jsonArr.optString(i, ""))
                }
            } catch (_: Exception) {
                rawItems.addAll(sourceResolved.lines())
            }
        } else {
            rawItems.addAll(sourceResolved.lines())
        }

        // 3. Chuẩn bị bộ lọc: Exclude Exact (mỗi từ một dòng)
        val rawExact = config["excludeExact"]?.toString() ?: ""
        val resolvedExact = resolveValue(rawExact, context)
        val exactSet = resolvedExact.lines()
            .map { it.trim().lowercase() }
            .filter { it.isNotEmpty() }
            .toSet()

        // Chuẩn bị bộ lọc: Exclude Contains (phân cách bằng dấu phẩy hoặc dòng)
        val rawContains = config["excludeContains"]?.toString() ?: ""
        val resolvedContains = resolveValue(rawContains, context)
        val containsList = resolvedContains.split(',', '\n')
            .map { it.trim().lowercase() }
            .filter { it.isNotEmpty() }

        // 4. Thực hiện lọc
        val processedItems = mutableListOf<String>()
        for (item in rawItems) {
            val text = if (cleanTrim) item.trim() else item
            if (removeEmpty && text.isEmpty()) continue

            val textLower = text.lowercase()
            var isMatched = false

            // a. Khớp chính xác (Exact match)
            if (exactSet.contains(textLower)) {
                isMatched = true
            }

            // b. Khớp chứa từ khóa (Contains match)
            if (!isMatched && containsList.any { kw -> textLower.contains(kw) }) {
                isMatched = true
            }

            // c. Khớp độ dài ngắn hơn quy định
            if (!isMatched && minLength != null && text.length < minLength) {
                isMatched = true
            }

            // Quyết định giữ hay bỏ dựa theo mode
            val shouldKeep = if (mode == "blacklist") !isMatched else isMatched
            if (shouldKeep) {
                processedItems.add(text)
            }
        }

        // 5. Loại bỏ trùng lặp nếu bật unique
        val finalItems = if (unique) processedItems.distinct() else processedItems

        // 6. Định dạng đầu ra
        val resultString = if (outputFormat == "lines") {
            finalItems.joinToString("\n")
        } else {
            val outJson = org.json.JSONArray()
            finalItems.forEach { outJson.put(it) }
            outJson.toString()
        }

        // 7. Gán kết quả vào biến
        if (targetVar.isNotBlank()) {
            context.variables[targetVar] = resultString
        }
        if (countVar.isNotBlank()) {
            context.variables[countVar] = finalItems.size.toString()
        }

        return@withContext Pair(true, resultString)
    }

    /**
     * Action COUNTER (🔢 Bộ đếm / Khởi tạo & Tính toán Biến)
     */
    suspend fun executeCounter(
        nodeId: String,
        config: Map<String, Any>,
        context: ExecutionContext
    ): Pair<Boolean, String> = withContext(Dispatchers.Default) {
        val targetVar = (config["targetVar"]?.toString()
            ?: config["saveToVar"]?.toString()
            ?: config["varName"]?.toString()
            ?: config["variable"]?.toString()
            ?: "").trim()

        if (targetVar.isBlank()) {
            throw ActionException("COUNTER Error [$nodeId]: 'targetVar' không được để trống!")
        }

        val rawValue = config["value"]?.toString() ?: ""
        val resolvedVal = resolveValue(rawValue, context).trim()
        val op = config["op"]?.toString()?.trim() ?: "="

        if (op == "=") {
            context.variables[targetVar] = resolvedVal
            return@withContext Pair(true, resolvedVal)
        }

        val currentValStr = context.variables[targetVar]?.toString()?.trim()?.ifBlank { "0" } ?: "0"
        val currentNum = currentValStr.toDoubleOrNull()
        val valNum = resolvedVal.toDoubleOrNull()

        if (currentNum == null || valNum == null) {
            throw ActionException("COUNTER Error [$nodeId]: Không thể tính toán vì giá trị không phải số! (current='$currentValStr', value='$resolvedVal')")
        }

        val resultNum = when (op) {
            "+" -> currentNum + valNum
            "-" -> currentNum - valNum
            "*" -> currentNum * valNum
            "/" -> {
                if (valNum == 0.0) {
                    throw ActionException("COUNTER Error [$nodeId]: Lỗi chia cho 0!")
                }
                currentNum / valNum
            }
            else -> throw ActionException("COUNTER Error [$nodeId]: Toán tử không hợp lệ '$op'")
        }

        val formattedResult = if (resultNum % 1.0 == 0.0) {
            resultNum.toLong().toString()
        } else {
            java.text.DecimalFormat("#.######").format(resultNum)
        }

        context.variables[targetVar] = formattedResult
        return@withContext Pair(true, formattedResult)
    }

    /**
     * Action IF_COMPARE (So sánh điều kiện)
     * Config parameters:
     *  - conditions: List of Map { left, op, right }
     *  - joinOp: "AND" hoặc "OR" (default: "AND")
     */
    suspend fun executeIfCompare(
        config: Map<String, Any>,
        context: ExecutionContext = ExecutionContext()
    ): Boolean = withContext(Dispatchers.Default) {
        @Suppress("UNCHECKED_CAST")
        val conditionsList = config["conditions"] as? List<Map<String, Any>>
            ?: throw ActionException("IF_COMPARE Error: Missing 'conditions' list in config")

        val joinOp = config["joinOp"]?.toString()?.uppercase() ?: "AND"

        if (conditionsList.isEmpty()) return@withContext true

        val results = conditionsList.map { cond ->
            val rawLeft = cond["left"]?.toString() ?: ""
            val rawRight = cond["right"]?.toString() ?: ""
            val op = cond["op"]?.toString()?.uppercase() ?: "=="

            val leftVal = resolveValue(rawLeft, context)
            val rightVal = resolveValue(rawRight, context)

            compareValues(leftVal, op, rightVal)
        }

        return@withContext if (joinOp == "OR") {
            results.any { it }
        } else {
            results.all { it }
        }
    }

    /**
     * Action LOOP_WHILE (Vòng lặp trong khi điều kiện đúng)
     * Returns:
     *  - "LAP": Điều kiện đúng VÀ currentLoops < maxLoops
     *  - "XONG": Điều kiện sai HOẶC currentLoops >= maxLoops
     */
    suspend fun executeLoopWhile(
        nodeId: String,
        config: Map<String, Any>,
        context: ExecutionContext,
        isBackEdge: Boolean
    ): String = withContext(Dispatchers.Default) {
        try {
            // 1. Quản lý số lần lặp
            if (!isBackEdge) {
                // Chạy từ ngoài vào -> Reset biến đếm
                context.loopCounters[nodeId] = 0
            }

            val currentLoops = context.loopCounters.getOrDefault(nodeId, 0)
            val rawMax = config["maxLoops"]?.toString() ?: "1000"
            val resolvedMax = resolveValue(rawMax, context)
            val maxLoops = resolvedMax.toIntOrNull() ?: 1000

            // 2. Đánh giá tất cả điều kiện
            @Suppress("UNCHECKED_CAST")
            val conditionsList = (config["conditions"] as? List<Map<String, Any>>) ?: emptyList()
            val joinOp = config["joinOp"]?.toString()?.uppercase() ?: "AND"

            val isConditionTrue = if (conditionsList.isEmpty()) {
                false
            } else {
                val results = conditionsList.map { cond ->
                    val rawLeft = cond["left"]?.toString() ?: ""
                    val rawRight = cond["right"]?.toString() ?: ""
                    val op = cond["op"]?.toString() ?: "=="

                    val leftVal = resolveValue(rawLeft, context)
                    val rightVal = resolveValue(rawRight, context)

                    compareValues(leftVal, op, rightVal)
                }

                if (joinOp == "OR") {
                    results.any { it }
                } else {
                    results.all { it }
                }
            }

            if (!isConditionTrue) {
                context.loopCounters.remove(nodeId)
                return@withContext "XONG"
            }

            // 3. Điều kiện TRUE -> Kiểm tra ngưỡng an toàn maxLoops
            if (currentLoops >= maxLoops) {
                context.loopCounters.remove(nodeId)
                return@withContext "XONG_MAX"
            }

            // 4. Hợp lệ -> Tăng đếm và đi vào cổng LAP
            context.loopCounters[nodeId] = currentLoops + 1
            return@withContext "LAP"
        } catch (e: Exception) {
            if (e is ActionException) throw e
            throw ActionException("LOOP_WHILE Error [$nodeId]: ${e.localizedMessage}", e)
        }
    }

    /**
     * Action HTTP_REQUEST (Gọi API ngoài)
     * Config parameters:
     *  - url: String
     *  - method: "GET", "POST", "PUT", "DELETE"
     *  - headers: Map<String, String>
     *  - body: String hoặc Map/JSON
     *  - saveToVar: String (Tên biến lưu kết quả response body)
     */
    suspend fun executeHttpRequest(
        config: Map<String, Any>,
        context: ExecutionContext = ExecutionContext()
    ): HttpResponse = withContext(Dispatchers.IO) {
        val rawUrl = config["url"]?.toString()
            ?: throw ActionException("HTTP_REQUEST Error: Missing 'url'")
        val url = resolveValue(rawUrl, context)
        val method = config["method"]?.toString()?.uppercase() ?: "GET"
        val saveToVar = config["saveToVar"]?.toString()

        @Suppress("UNCHECKED_CAST")
        val headersMap = (config["headers"] as? Map<String, String>) ?: emptyMap()
        val resolvedHeaders = headersMap.mapValues { resolveValue(it.value, context) }
        val rawBody = config["body"]

        try {
            val requestBuilder = Request.Builder().url(url)

            if (resolvedHeaders.isNotEmpty()) {
                requestBuilder.headers(resolvedHeaders.toHeaders())
            }

            val mediaType = "application/json; charset=utf-8".toMediaType()
            val bodyString = when (rawBody) {
                is String -> resolveValue(rawBody, context)
                is Map<*, *> -> resolveValue(JSONObject(rawBody as Map<*, *>).toString(), context)
                else -> resolveValue(rawBody?.toString() ?: "", context)
            }

            when (method) {
                "GET" -> requestBuilder.get()
                "POST" -> requestBuilder.post(bodyString.toRequestBody(mediaType))
                "PUT" -> requestBuilder.put(bodyString.toRequestBody(mediaType))
                "DELETE" -> {
                    if (bodyString.isNotBlank()) {
                        requestBuilder.delete(bodyString.toRequestBody(mediaType))
                    } else {
                        requestBuilder.delete()
                    }
                }
                else -> throw ActionException("HTTP_REQUEST Error: Unsupported HTTP method: $method")
            }

            val response = httpClient.newCall(requestBuilder.build()).execute()
            val responseText = response.body?.string() ?: ""

            val httpResponse = HttpResponse(
                statusCode = response.code,
                body = responseText,
                isSuccessful = response.isSuccessful
            )

            if (!saveToVar.isNullOrBlank()) {
                context.variables[saveToVar] = responseText
            }

            return@withContext httpResponse
        } catch (e: Exception) {
            if (e is ActionException) throw e
            throw ActionException("HTTP_REQUEST Exception to $url: ${e.localizedMessage}", e)
        }
    }

    // =========================================================================
    // HELPER PRIVATE FUNCTIONS
    // =========================================================================

    private suspend fun performTapAtPoint(
        service: AccessibilityService,
        x: Float,
        y: Float,
        kind: String,
        holdMs: Long
    ) {
        val metrics=service.resources.displayMetrics
        require(x.isFinite() && y.isFinite() && x>=0 && y>=0 && x<metrics.widthPixels && y<metrics.heightPixels) { "Tọa độ bấm nằm ngoài màn hình" }
        require(kind in setOf("single","double","hold","long")) { "Kiểu bấm không hợp lệ" }
        val safeX = x.coerceAtLeast(0f)
        val safeY = y.coerceAtLeast(0f)

        when (kind) {
            "double" -> {
                dispatchClickGesture(service, safeX, safeY, 50)
                delay(100)
                dispatchClickGesture(service, safeX, safeY, 50)
            }
            "hold", "long" -> {
                dispatchClickGesture(service, safeX, safeY, holdMs)
            }
            else -> { // "single"
                dispatchClickGesture(service, safeX, safeY, 50)
            }
        }
    }

    private suspend fun dispatchClickGesture(
        service: AccessibilityService,
        x: Float,
        y: Float,
        durationMs: Long
    ) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            val path = Path().apply { moveTo(x, y) }
            val stroke = GestureDescription.StrokeDescription(path, 0, durationMs)
            val gesture = GestureDescription.Builder().addStroke(stroke).build()
            awaitGesture(service, gesture, durationMs)
        }
    }

    private suspend fun performGestureSwipe(
        service: AccessibilityService,
        startX: Float,
        startY: Float,
        endX: Float,
        endY: Float,
        durationMs: Long
    ) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            val path = Path().apply {
                moveTo(startX.coerceAtLeast(0f), startY.coerceAtLeast(0f))
                lineTo(endX.coerceAtLeast(0f), endY.coerceAtLeast(0f))
            }
            val stroke = GestureDescription.StrokeDescription(path, 0, durationMs)
            val gesture = GestureDescription.Builder().addStroke(stroke).build()
            awaitGesture(service, gesture, durationMs)
        }
    }
    private suspend fun awaitGesture(service: AccessibilityService, gesture: GestureDescription, duration: Long) {
        require(duration in 1..60000) { "Thời gian gesture phải nằm trong 1..60000 ms" }
        withTimeout(duration + 5000) {
            withContext(Dispatchers.Main) {
                suspendCancellableCoroutine<Unit> { continuation ->
                    val accepted = service.dispatchGesture(gesture, object: AccessibilityService.GestureResultCallback() {
                        override fun onCompleted(description: GestureDescription?) { if(continuation.isActive) continuation.resume(Unit) }
                        override fun onCancelled(description: GestureDescription?) { if(continuation.isActive) continuation.resumeWithException(ActionException("Gesture bị Android hủy")) }
                    }, null)
                    if(!accepted && continuation.isActive) continuation.resumeWithException(ActionException("Android từ chối gesture"))
                }
            }
        }
    }

    private fun findAllNodesByXPath(root: AccessibilityNodeInfo?, xpathQuery: String): List<AccessibilityNodeInfo> {
        if (root == null || xpathQuery.isBlank()) return emptyList()
        val selection = XPathSelection.parse(xpathQuery)
        val cleanXPath = selection.query
        
        val stepPattern = Regex("""^//([a-zA-Z0-9_.*$]+)(?:\[(.+)\])?$""")
        val match = stepPattern.find(cleanXPath)

        val targetTag: String?
        val predicateStr: String?

        if (match != null) {
            val rawTag = match.groupValues[1]
            targetTag = if (rawTag == "*" || rawTag.isBlank()) null else rawTag
            val rawPred = match.groupValues.getOrNull(2)

            val trailingIndex = Regex("""\[(\d+)\]$""").find(rawPred ?: "")
            if (trailingIndex != null) {
                predicateStr = rawPred?.substringBeforeLast('[')?.trim()
            } else {
                predicateStr = rawPred?.trim()
            }
        } else {
            targetTag = null
            predicateStr = if (cleanXPath.contains("[")) {
                cleanXPath.substringAfter("[").substringBeforeLast("]").trim()
            } else null
        }

        val conditions = parseXPathConditions(predicateStr)
        val matchedNodes = mutableListOf<AccessibilityNodeInfo>()
        collectMatchingXPathNodes(root, targetTag, conditions, matchedNodes, selection.index ?: -1)
        return selection.select(matchedNodes)
    }


    private fun getNodesFromAllWindows(service: AccessibilityService, locator: Any): List<AccessibilityNodeInfo> {
        val results = mutableListOf<AccessibilityNodeInfo>()
        val root = service.rootInActiveWindow
        if (root != null) {
            results.addAll(findAllNodesByLocator(root, locator))
        }
        val windows = service.windows
        if (windows != null) {
            for (window in windows) {
                val wRoot = window.root
                if (wRoot != null && wRoot != root) {
                    val wResults = findAllNodesByLocator(wRoot, locator)
                    for (res in wResults) {
                        if (!results.contains(res)) {
                            results.add(res)
                        }
                    }
                }
            }
        }
        return results
    }

    internal fun findAllNodesByLocator(root: AccessibilityNodeInfo, locator: Any): List<AccessibilityNodeInfo> {
        when (locator) {
            is String -> {
                val clean = locator.trim()
                if (clean.startsWith("//") || clean.startsWith("(//") || clean.startsWith("xpath:", true) || clean.startsWith("/") || clean.contains("[@")) {
                    val xp = if (clean.startsWith("xpath:", true)) clean.substringAfter("xpath:").trim() else clean
                    return findAllNodesByXPath(root, xp)
                }
                for(prefix in listOf("id:", "text:", "desc:")) {
                    if(clean.startsWith(prefix,true)) return findAllNodesByLocator(root,mapOf("kind" to prefix.dropLast(1),"value" to clean.substring(prefix.length)))
                }
                val results = mutableListOf<AccessibilityNodeInfo>()
                fun traverse(node: AccessibilityNodeInfo?) {
                    if (node == null) return
                    val txt = node.text?.toString() ?: ""
                    val desc = node.contentDescription?.toString() ?: ""
                    val id = node.viewIdResourceName ?: ""
                    if (txt.contains(clean, true) || desc.contains(clean, true) || id.contains(clean, true)) {
                        results.add(node)
                    }
                    for (i in 0 until node.childCount) traverse(node.getChild(i))
                }
                traverse(root)
                return results
            }
            is Map<*, *> -> {
                var resId = locator["id"]?.toString() ?: locator["resourceId"]?.toString()
                var text = locator["text"]?.toString()
                var desc = locator["contentDesc"]?.toString() ?: locator["desc"]?.toString()
                var xpath = locator["xpath"]?.toString()
                val rawClassName = locator["className"]?.toString() ?: locator["class"]?.toString()
                val className = rawClassName?.removePrefix("//")?.removePrefix("/")?.trim()

                var resIdPattern: String? = null
                var textPattern: String? = null
                var descPattern: String? = null

                fun sanitizeResourceIdPattern(raw: String?): String? {
                    if (raw.isNullOrBlank()) return null
                    var s = raw.trim()
                    val endsWithStar = s.endsWith("*") || s.endsWith("*\"") || s.endsWith("*'") || s.endsWith("*]") || s.endsWith("*\"]") || s.endsWith("*']")
                    if (s.contains("@resource-id=")) {
                        s = s.substringAfter("@resource-id=")
                    } else if (s.contains("resource-id=")) {
                        s = s.substringAfter("resource-id=")
                    } else if (s.contains("@id=")) {
                        s = s.substringAfter("@id=")
                    }
                    val clean = s.trim { it in setOf(' ', '"', '\'', '[', ']', '/', '*', '\\') }
                    return if (endsWithStar) "$clean*" else clean
                }

                val kind = locator["kind"]?.toString()?.lowercase()?.trim()
                val value = locator["value"]?.toString()?.trim()
                val tag = if (className.isNullOrBlank()) "*" else className

                if (kind != null && value != null) {
                    when (kind) {
                        "id", "resourceid" -> {
                            resId = sanitizeResourceIdPattern(value)
                            if (xpath.isNullOrBlank() && !className.isNullOrBlank() && !resId.isNullOrBlank()) {
                                xpath = "//$className[@resource-id='$resId']"
                            }
                        }
                        "resourceidpattern", "residpattern", "resource_id_pattern" -> {
                            val cleanVal = sanitizeResourceIdPattern(value) ?: value
                            val pattern = cleanVal.replace(".*", "*").trim()
                            resIdPattern = pattern
                            if (pattern.endsWith("*")) {
                                val prefix = pattern.removeSuffix("*")
                                xpath = "//$tag[starts-with(@resource-id, '$prefix')]"
                            } else if (pattern.startsWith("*")) {
                                val suffix = pattern.removePrefix("*")
                                xpath = "//$tag[ends-with(@resource-id, '$suffix')]"
                            } else {
                                xpath = "//$tag[contains(@resource-id, '$pattern')]"
                            }
                        }
                        "text" -> {
                            text = value
                            if (xpath.isNullOrBlank() && !className.isNullOrBlank()) {
                                xpath = "//$className[@text='$text']"
                            }
                        }
                        "textpattern" -> {
                            val pattern = value.replace(".*", "*").trim()
                            textPattern = pattern
                            if (pattern.endsWith("*")) {
                                val prefix = pattern.removeSuffix("*")
                                xpath = "//$tag[starts-with(@text, '$prefix')]"
                            } else {
                                xpath = "//$tag[contains(@text, '$pattern')]"
                            }
                        }
                        "desc", "contentdesc", "accessibilityid" -> {
                            desc = value
                            if (xpath.isNullOrBlank() && !className.isNullOrBlank()) {
                                xpath = "//$className[@content-desc='$desc']"
                            }
                        }
                        "descpattern" -> {
                            val pattern = value.replace(".*", "*").trim()
                            descPattern = pattern
                            if (pattern.endsWith("*")) {
                                val prefix = pattern.removeSuffix("*")
                                xpath = "//$tag[starts-with(@content-desc, '$prefix')]"
                            } else {
                                xpath = "//$tag[contains(@content-desc, '$pattern')]"
                            }
                        }
                        "xpath" -> xpath = value
                    }
                }

                if (!className.isNullOrBlank() && xpath.isNullOrBlank()) {
                    if (!resId.isNullOrBlank()) {
                        xpath = "//$className[@resource-id='$resId']"
                    } else if (!text.isNullOrBlank()) {
                        xpath = "//$className[@text='$text']"
                    } else if (!desc.isNullOrBlank()) {
                        xpath = "//$className[@content-desc='$desc']"
                    }
                }

                if (xpath.isNullOrBlank() && (kind == null || kind == "xpath") && value != null && (value.startsWith("//") || value.startsWith("xpath:"))) {
                    xpath = if (value.startsWith("xpath:", true)) value.substringAfter("xpath:").trim() else value
                }

                if (locator["resIdPattern"] != null) resIdPattern = locator["resIdPattern"].toString()
                if (locator["textPattern"] != null) textPattern = locator["textPattern"].toString()
                if (locator["descPattern"] != null) descPattern = locator["descPattern"].toString()

                if (!xpath.isNullOrBlank()) {
                    // Never replace a missing indexed XPath with an unrelated input/root.
                    return findAllNodesByXPath(root, xpath)
                }

                // Thử tìm nhanh bằng findAccessibilityNodeInfosByViewId nếu có resId
                if (root != null && !resId.isNullOrBlank()) {
                    val directNodes = mutableListOf<AccessibilityNodeInfo>()
                    directNodes.addAll(root.findAccessibilityNodeInfosByViewId(resId))
                    val entry = resId.substringAfter(":id/")
                    if (directNodes.isEmpty() && entry.isNotBlank()) {
                        listOf("com.ss.android.ugc.trill", "com.zhiliaoapp.musically", "com.ss.android.ugc.aweme", "com.ss.android.ugc.aweme.lite").forEach { pkg ->
                            if (directNodes.isEmpty()) {
                                directNodes.addAll(root.findAccessibilityNodeInfosByViewId("$pkg:id/$entry"))
                            }
                        }
                    }
                    if (directNodes.isNotEmpty()) {
                        val filtered = if (!className.isNullOrBlank()) {
                            val simpleTag = className.substringAfterLast('.')
                            directNodes.filter { n ->
                                val cls = n.className?.toString() ?: ""
                                cls.equals(className, true) || cls.endsWith(".$className", true) || cls.contains(simpleTag, true)
                            }
                        } else directNodes
                        if (filtered.isNotEmpty()) return filtered
                    }
                }

                fun createPatternRegex(patternStr: String?): Regex? {
                    if (patternStr.isNullOrBlank()) return null
                    val clean = patternStr.trim()
                    if (clean == "*") return Regex(".*")
                    val regexStr = clean.split("*").joinToString(".*") { Regex.escape(it) }
                    return Regex(regexStr, RegexOption.IGNORE_CASE)
                }

                val resIdRegex = createPatternRegex(resIdPattern)
                val textRegex = createPatternRegex(textPattern)
                val descRegex = createPatternRegex(descPattern)

                val results = mutableListOf<AccessibilityNodeInfo>()
                fun traverse(node: AccessibilityNodeInfo?) {
                    if (node == null) return
                    var match = true

                    if (!className.isNullOrBlank()) {
                        val cls = node.className?.toString() ?: ""
                        val simpleTag = className.substringAfterLast('.')
                        val matchesTag = cls.equals(className, ignoreCase = true) ||
                                cls.endsWith(".$className", ignoreCase = true) ||
                                cls.endsWith("$$className", ignoreCase = true) ||
                                cls.contains(simpleTag, ignoreCase = true)
                        if (!matchesTag) match = false
                    }

                    if (match && !resId.isNullOrBlank()) {
                        val nid = node.viewIdResourceName ?: ""
                        val nidEntry = nid.substringAfter(":id/")
                        val resIdEntry = resId.substringAfter(":id/")
                        val matchesRes = nid.equals(resId, true) ||
                                nid.endsWith(":id/$resId", true) ||
                                (resIdEntry.isNotBlank() && nidEntry.equals(resIdEntry, true)) ||
                                nid.endsWith("/$resIdEntry", true)
                        if (!matchesRes) match = false
                    }
                    if (match && !resIdPattern.isNullOrBlank()) {
                        val nid = node.viewIdResourceName ?: ""
                        val cleanPat = resIdPattern.replace(".*", "*").trim()
                        val matchesId = when {
                            cleanPat.endsWith("*") && !cleanPat.startsWith("*") -> {
                                val prefix = cleanPat.removeSuffix("*")
                                nid.startsWith(prefix, ignoreCase = true) || nid.substringAfter(":id/").startsWith(prefix, ignoreCase = true)
                            }
                            cleanPat.startsWith("*") && !cleanPat.endsWith("*") -> {
                                val suffix = cleanPat.removePrefix("*")
                                nid.endsWith(suffix, ignoreCase = true)
                            }
                            cleanPat.contains("*") -> {
                                resIdRegex?.containsMatchIn(nid) == true || resIdRegex?.containsMatchIn(nid.substringAfter(":id/")) == true
                            }
                            else -> {
                                nid.contains(cleanPat, ignoreCase = true)
                            }
                        }
                        if (!matchesId) match = false
                    }

                    if (match && !text.isNullOrBlank()) {
                        val ntxt = node.text?.toString() ?: ""
                        if (!ntxt.contains(text, true)) match = false
                    }
                    if (match && textRegex != null) {
                        val ntxt = node.text?.toString() ?: ""
                        if (!textRegex.containsMatchIn(ntxt)) match = false
                    }

                    if (match && !desc.isNullOrBlank()) {
                        val ndesc = node.contentDescription?.toString() ?: ""
                        if (!ndesc.contains(desc, true)) match = false
                    }
                    if (match && descRegex != null) {
                        val ndesc = node.contentDescription?.toString() ?: ""
                        if (!descRegex.containsMatchIn(ndesc)) match = false
                    }

                    val hasCriteria = !className.isNullOrBlank() || !resId.isNullOrBlank() ||
                            !text.isNullOrBlank() || !desc.isNullOrBlank() ||
                            resIdRegex != null || textRegex != null || descRegex != null ||
                            !resIdPattern.isNullOrBlank()

                    if (match && hasCriteria) {
                        results.add(node)
                    }
                    for (i in 0 until node.childCount) traverse(node.getChild(i))
                }
                traverse(root)
                return results
            }
        }
        return emptyList()
    }

    private fun findNodeByLocator(root: AccessibilityNodeInfo, locator: Any): AccessibilityNodeInfo? {
        return findAllNodesByLocator(root, locator).firstOrNull()
    }

    private enum class XPathOp {
        EQUALS, CONTAINS, STARTS_WITH, ENDS_WITH
    }

    private data class XPathCondition(
        val attribute: String,
        val op: XPathOp,
        val expectedValue: String
    )

    // =========================================================================
    // BỘ PHÂN TÍCH VÀ TÌM KIẾM XPATH CHUẨN CHO ACCESSIBILITY NODE INFO
    // Hỗ trợ:
    // - Match chính xác (=): [@content-desc="Hồ sơ"], [@text="..."], [@resource-id="..."]
    // - Match chứa (contains): [contains(@content-desc, 'Hồ sơ')], [contains(@text, '...')]
    // - Match bắt đầu (starts-with): [starts-with(@text, '...')]
    // - Match kết thúc (ends-with): [ends-with(@resource-id, '...')]
    // - Tag filter: //android.widget.TextView, //Button, //node
    // - Boolean flags: [@clickable="true"], [@enabled="true"], [@selected="true"]
    // - Kết hợp điều kiện: and
    // - Index: (//node)[1], (//node)[2], //node[1]
    // =========================================================================
    fun findNodeByXPath(root: AccessibilityNodeInfo?, xpathQuery: String): AccessibilityNodeInfo? =
        findAllNodesByXPath(root, xpathQuery).firstOrNull()

    private fun parseXPathConditions(predicateStr: String?): List<XPathCondition> {
        if (predicateStr.isNullOrBlank()) return emptyList()

        val rawParts = predicateStr.split(Regex("""(?i)\s+and\s+"""))
        val conditions = mutableListOf<XPathCondition>()

        for (part in rawParts) {
            val p = part.trim()
            if (p.isEmpty()) continue

            // contains(@attr, 'val') hoặc contains(@attr, "val")
            val containsMatch = Regex("""(?i)contains\s*\(\s*@([a-zA-Z0-9_-]+)\s*,\s*['"](.*?)['"]\s*\)""").find(p)
            if (containsMatch != null) {
                conditions.add(
                    XPathCondition(
                        attribute = containsMatch.groupValues[1].lowercase(),
                        op = XPathOp.CONTAINS,
                        expectedValue = containsMatch.groupValues[2]
                    )
                )
                continue
            }

            // starts-with(@attr, 'val')
            val startsWithMatch = Regex("""(?i)starts-with\s*\(\s*@([a-zA-Z0-9_-]+)\s*,\s*['"](.*?)['"]\s*\)""").find(p)
            if (startsWithMatch != null) {
                conditions.add(
                    XPathCondition(
                        attribute = startsWithMatch.groupValues[1].lowercase(),
                        op = XPathOp.STARTS_WITH,
                        expectedValue = startsWithMatch.groupValues[2]
                    )
                )
                continue
            }

            // ends-with(@attr, 'val')
            val endsWithMatch = Regex("""(?i)ends-with\s*\(\s*@([a-zA-Z0-9_-]+)\s*,\s*['"](.*?)['"]\s*\)""").find(p)
            if (endsWithMatch != null) {
                conditions.add(
                    XPathCondition(
                        attribute = endsWithMatch.groupValues[1].lowercase(),
                        op = XPathOp.ENDS_WITH,
                        expectedValue = endsWithMatch.groupValues[2]
                    )
                )
                continue
            }

            // @attr = 'val' hoặc @attr = "val" (Exact match chuẩn XPath)
            val eqMatchQuoted = Regex("""@([a-zA-Z0-9_-]+)\s*=\s*['"](.*?)['"]""").find(p)
            if (eqMatchQuoted != null) {
                conditions.add(
                    XPathCondition(
                        attribute = eqMatchQuoted.groupValues[1].lowercase(),
                        op = XPathOp.EQUALS,
                        expectedValue = eqMatchQuoted.groupValues[2]
                    )
                )
                continue
            }

            // @attr = true / false / 123 (unquoted)
            val eqMatchUnquoted = Regex("""@([a-zA-Z0-9_-]+)\s*=\s*([a-zA-Z0-9_.-]+)""").find(p)
            if (eqMatchUnquoted != null) {
                conditions.add(
                    XPathCondition(
                        attribute = eqMatchUnquoted.groupValues[1].lowercase(),
                        op = XPathOp.EQUALS,
                        expectedValue = eqMatchUnquoted.groupValues[2]
                    )
                )
                continue
            }
        }
        return conditions
    }

    private fun collectMatchingXPathNodes(
        node: AccessibilityNodeInfo?,
        targetTag: String?,
        conditions: List<XPathCondition>,
        outputList: MutableList<AccessibilityNodeInfo>,
        targetIndex: Int
    ) {
        if (node == null) return

        if (matchesXPathNode(node, targetTag, conditions)) {
            outputList.add(node)
            if (targetIndex > 0 && outputList.size >= targetIndex) {
                return
            }
        }

        for (i in 0 until node.childCount) {
            val child = node.getChild(i)
            collectMatchingXPathNodes(child, targetTag, conditions, outputList, targetIndex)
            if (targetIndex > 0 && outputList.size >= targetIndex) {
                return
            }
        }
    }

    private fun matchesXPathNode(
        node: AccessibilityNodeInfo,
        targetTag: String?,
        conditions: List<XPathCondition>
    ): Boolean {
        // 1. Kiểm tra tag nếu có
        if (targetTag != null && targetTag != "*") {
            val cls = node.className?.toString() ?: ""
            val simpleTag = targetTag.substringAfterLast('.')
            val matchesTag = cls.equals(targetTag, ignoreCase = true) ||
                    cls.endsWith(".$targetTag", ignoreCase = true) ||
                    cls.endsWith("$$targetTag", ignoreCase = true) ||
                    cls.contains(simpleTag, ignoreCase = true)
            if (!matchesTag) return false
        }

        // 2. Kiểm tra tất cả điều kiện predicate
        for (cond in conditions) {
            val attrName = cond.attribute
            val expected = cond.expectedValue
            val actual = when (attrName) {
                "content-desc", "contentdesc", "contentdescription", "desc" -> {
                    val desc = node.contentDescription?.toString()?.trim() ?: ""
                    if (desc.isNotBlank()) desc else (node.text?.toString()?.trim() ?: "")
                }
                "text" -> {
                    val txt = node.text?.toString()?.trim() ?: ""
                    if (txt.isNotBlank()) txt else (node.contentDescription?.toString()?.trim() ?: "")
                }
                "resource-id", "resourceid", "id" -> {
                    node.viewIdResourceName?.trim() ?: ""
                }
                "class", "classname" -> {
                    node.className?.toString()?.trim() ?: ""
                }
                "clickable" -> node.isClickable.toString()
                "enabled" -> node.isEnabled.toString()
                "selected" -> node.isSelected.toString()
                "checked" -> node.isChecked.toString()
                "focused" -> node.isFocused.toString()
                "visible", "visible-to-user" -> {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.JELLY_BEAN_MR2) {
                        node.isVisibleToUser.toString()
                    } else {
                        "true"
                    }
                }
                else -> ""
            }

            val isConditionSatisfied = when (cond.op) {
                XPathOp.EQUALS -> {
                    if (attrName in listOf("resource-id", "resourceid", "id")) {
                        val actualEntry = actual.substringAfter(":id/")
                        val expectedEntry = expected.substringAfter(":id/")
                        actual.equals(expected, ignoreCase = true) ||
                                actual.endsWith(":id/$expected", ignoreCase = true) ||
                                (expectedEntry.isNotBlank() && actualEntry.equals(expectedEntry, ignoreCase = true)) ||
                                actual.endsWith("/$expectedEntry", ignoreCase = true) ||
                                actual.endsWith(":id/$expectedEntry", ignoreCase = true)
                    } else if (attrName in listOf("clickable", "enabled", "selected", "checked", "focused", "visible", "visible-to-user")) {
                        actual.equals(expected, ignoreCase = true)
                    } else {
                        // CHUẨN XPATH: [@content-desc="Hồ sơ"] bắt buộc phải khớp chính xác tuyệt đối (equals)
                        // Tuyệt đối không cho phép "Hồ sơ #... " match ở đây
                        actual.equals(expected, ignoreCase = true)
                    }
                }
                XPathOp.CONTAINS -> {
                    if (attrName in listOf("resource-id", "resourceid", "id")) {
                        val expectedEntry = expected.substringAfter(":id/")
                        actual.contains(expected, ignoreCase = true) ||
                                (expectedEntry.isNotBlank() && actual.substringAfter(":id/").contains(expectedEntry, ignoreCase = true))
                    } else {
                        actual.contains(expected, ignoreCase = true)
                    }
                }
                XPathOp.STARTS_WITH -> {
                    val cleanExp = expected.removeSuffix("*").trim()
                    val expectedEntry = cleanExp.substringAfter(":id/").trim()
                    val actualEntry = actual.substringAfter(":id/").trim()
                    actual.startsWith(cleanExp, ignoreCase = true) ||
                            actualEntry.startsWith(cleanExp, ignoreCase = true) ||
                            (expectedEntry.isNotBlank() && actualEntry.startsWith(expectedEntry, ignoreCase = true)) ||
                            (attrName in listOf("resource-id", "resourceid", "id") && cleanExp.endsWith(":id/") && actual.contains(":id/"))
                }
                XPathOp.ENDS_WITH -> {
                    val expectedEntry = expected.substringAfter(":id/")
                    val actualEntry = actual.substringAfter(":id/")
                    actual.endsWith(expected, ignoreCase = true) ||
                            (attrName in listOf("resource-id", "resourceid", "id") && (
                                actualEntry.endsWith(expected, ignoreCase = true) ||
                                (expectedEntry.isNotBlank() && actualEntry.endsWith(expectedEntry, ignoreCase = true))
                            ))
                }
            }

            if (!isConditionSatisfied) return false
        }

        return true
    }

    private fun findNodeByResourceId(node: AccessibilityNodeInfo?, targetId: String): AccessibilityNodeInfo? {
        if (node == null) return null
        val resId = node.viewIdResourceName ?: ""
        if (resId.equals(targetId, ignoreCase = true) || resId.endsWith(":id/$targetId", ignoreCase = true)) {
            return node
        }
        for (i in 0 until node.childCount) {
            val child = node.getChild(i)
            val result = findNodeByResourceId(child, targetId)
            if (result != null) return result
        }
        return null
    }

    private fun findNodeByTextExact(node: AccessibilityNodeInfo?, target: String): AccessibilityNodeInfo? {
        if (node == null) return null
        val txt = node.text?.toString()?.trim() ?: ""
        if (txt.equals(target, ignoreCase = true)) {
            return node
        }
        for (i in 0 until node.childCount) {
            val child = node.getChild(i)
            val result = findNodeByTextExact(child, target)
            if (result != null) return result
        }
        return null
    }

    private fun findNodeByTextContains(node: AccessibilityNodeInfo?, target: String): AccessibilityNodeInfo? {
        if (node == null) return null
        val txt = node.text?.toString()?.trim() ?: ""
        if (txt.contains(target, ignoreCase = true)) {
            return node
        }
        for (i in 0 until node.childCount) {
            val child = node.getChild(i)
            val result = findNodeByTextContains(child, target)
            if (result != null) return result
        }
        return null
    }

    private fun findNodeByTextExactOrContains(node: AccessibilityNodeInfo?, target: String): AccessibilityNodeInfo? {
        // PASS 1: Ưu tiên tìm khớp chính xác trên toàn bộ cây UI trước
        findNodeByTextExact(node, target)?.let { return it }
        // PASS 2: Chỉ khi không có element nào khớp chính xác mới fallback tìm chứa (contains)
        return findNodeByTextContains(node, target)
    }

    private fun findNodeByContentDescExact(node: AccessibilityNodeInfo?, target: String): AccessibilityNodeInfo? {
        if (node == null) return null
        val desc = node.contentDescription?.toString()?.trim() ?: ""
        if (desc.equals(target, ignoreCase = true)) {
            return node
        }
        for (i in 0 until node.childCount) {
            val child = node.getChild(i)
            val result = findNodeByContentDescExact(child, target)
            if (result != null) return result
        }
        return null
    }

    private fun findNodeByContentDescContains(node: AccessibilityNodeInfo?, target: String): AccessibilityNodeInfo? {
        if (node == null) return null
        val desc = node.contentDescription?.toString()?.trim() ?: ""
        if (desc.contains(target, ignoreCase = true)) {
            return node
        }
        for (i in 0 until node.childCount) {
            val child = node.getChild(i)
            val result = findNodeByContentDescContains(child, target)
            if (result != null) return result
        }
        return null
    }

    private fun findNodeByContentDescExactOrContains(node: AccessibilityNodeInfo?, target: String): AccessibilityNodeInfo? {
        // PASS 1: Ưu tiên tìm khớp chính xác trên toàn bộ cây UI trước
        findNodeByContentDescExact(node, target)?.let { return it }
        // PASS 2: Chỉ khi không có element nào khớp chính xác mới fallback tìm chứa (contains)
        return findNodeByContentDescContains(node, target)
    }

    private fun findFirstEditText(node: AccessibilityNodeInfo?): AccessibilityNodeInfo? {
        if (node == null) return null
        if (node.className?.toString()?.contains("EditText", ignoreCase = true) == true) {
            return node
        }
        for (i in 0 until node.childCount) {
            val child = node.getChild(i)
            val result = findFirstEditText(child)
            if (result != null) return result
        }
        return null
    }

    private fun clearNodeText(node: AccessibilityNodeInfo) {
        val arguments = Bundle().apply {
            putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, "")
        }
        if(!node.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, arguments)) throw ActionException("Android từ chối xóa nội dung ô nhập")
    }

    private fun isVisibleTapTarget(node: AccessibilityNodeInfo): Boolean {
        val bounds = Rect()
        node.getBoundsInScreen(bounds)
        return node.isVisibleToUser && node.isEnabled && bounds.width() > 0 && bounds.height() > 0 && bounds.right > 0 && bounds.bottom > 0
    }

    private fun getHumanRandomNodeClickPoint(node: AccessibilityNodeInfo, borderPercent: Float = 0.15f, allowParentFallback: Boolean = true): Pair<Float, Float> {
        val rect = Rect()
        node.getBoundsInScreen(rect)

        var targetRect = rect
        if (allowParentFallback && (rect.left < 0 || rect.width() <= 20)) {
            var p = node.parent
            while (p != null) {
                val pRect = Rect()
                p.getBoundsInScreen(pRect)
                if (pRect.left >= 0 && pRect.width() > 20) {
                    targetRect = pRect
                    break
                }
                p = p.parent
            }
        }

        val width = targetRect.width().toFloat()
        val height = targetRect.height().toFloat()

        val insetX = (width * borderPercent).coerceAtMost(width * 0.3f)
        val insetY = (height * borderPercent).coerceAtMost(height * 0.3f)

        val minX = (targetRect.left + insetX).coerceAtLeast(0f)
        val maxX = (targetRect.right - insetX).coerceAtLeast(minX + 1f)

        val minY = (targetRect.top + insetY).coerceAtLeast(0f)
        val maxY = (targetRect.bottom - insetY).coerceAtLeast(minY + 1f)

        val randomX = minX + (Math.random().toFloat() * (maxX - minX))
        val randomY = minY + (Math.random().toFloat() * (maxY - minY))

        return Pair(randomX, randomY)
    }

    private fun parseCoordVal(valObj: Any?): Float? {
        return when (valObj) {
            is Number -> valObj.toFloat()
            is String -> valObj.trim().toFloatOrNull()
            else -> null
        }
    }

    private fun parsePoint(obj: Any?): Pair<Float, Float>? {
        return when (obj) {
            is Map<*, *> -> {
                val x = parseCoordVal(obj["x"]) ?: return null
                val y = parseCoordVal(obj["y"]) ?: return null
                Pair(x, y)
            }
            is List<*> -> {
                if (obj.size >= 2) {
                    val x = parseCoordVal(obj[0]) ?: return null
                    val y = parseCoordVal(obj[1]) ?: return null
                    Pair(x, y)
                } else null
            }
            else -> null
        }
    }

    private fun parseArea(obj: Any?): FloatArray? {
        return when (obj) {
            is Map<*, *> -> {
                val x1 = parseCoordVal(obj["x1"]) ?: return null
                val y1 = parseCoordVal(obj["y1"]) ?: return null
                val x2 = parseCoordVal(obj["x2"]) ?: return null
                val y2 = parseCoordVal(obj["y2"]) ?: return null
                floatArrayOf(x1, y1, x2, y2)
            }
            is List<*> -> {
                if (obj.size >= 4) {
                    val x1 = parseCoordVal(obj[0]) ?: return null
                    val y1 = parseCoordVal(obj[1]) ?: return null
                    val x2 = parseCoordVal(obj[2]) ?: return null
                    val y2 = parseCoordVal(obj[3]) ?: return null
                    floatArrayOf(x1, y1, x2, y2)
                } else null
            }
            else -> null
        }
    }

    fun resolveValue(rawStr: String, context: ExecutionContext): String {
        val regex = Regex("\\{\\{([^}]+)\\}\\}")
        return regex.replace(rawStr) { matchResult ->
            val varName = matchResult.groupValues[1].trim()
            context.variables[varName]?.toString() ?: ""
        }
    }

    private fun compareValues(left: String, op: String, right: String): Boolean {
        val leftNum = left.toDoubleOrNull()
        val rightNum = right.toDoubleOrNull()

        if (leftNum != null && rightNum != null) {
            return when (op) {
                "==", "=" -> leftNum == rightNum
                "!=" -> leftNum != rightNum
                ">" -> leftNum > rightNum
                ">=" -> leftNum >= rightNum
                "<" -> leftNum < rightNum
                "<=" -> leftNum <= rightNum
                else -> leftNum == rightNum
            }
        } else {
            return when (op) {
                "==", "=" -> left.equals(right, ignoreCase = true)
                "!=" -> !left.equals(right, ignoreCase = true)
                "CONTAINS" -> left.contains(right, ignoreCase = true)
                "STARTS_WITH" -> left.startsWith(right, ignoreCase = true)
                "ENDS_WITH" -> left.endsWith(right, ignoreCase = true)
                else -> left.equals(right, ignoreCase = true)
            }
        }
    }
}




