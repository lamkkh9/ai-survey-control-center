package com.example.xem_video.engine

import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import java.net.URI

data class LaunchPlan(val packageName: String, val activity: String = "", val deeplink: String? = null)

object LaunchActions {
    fun plan(cfg: Map<String, Any>): LaunchPlan {
        val pkg = cfg["package"]?.toString()?.trim().orEmpty()
        require(pkg.isNotEmpty() && pkg.none { it.isWhitespace() }) { "Thiếu package hoặc package chứa khoảng trắng" }
        return when (val mode = cfg["launchMode"]?.toString() ?: "app") {
            "app" -> LaunchPlan(pkg, cfg["activity"]?.toString()?.trim().orEmpty())
            "deeplink" -> {
                val url = cfg["deeplink"]?.toString()?.trim().orEmpty()
                require(url.isNotEmpty() && url.none { it.isWhitespace() || it.isISOControl() }) { "Thiếu Deeplink/URL hoặc đường dẫn chứa khoảng trắng" }
                val uri = try { URI(url) } catch (_: Exception) { throw ActionException("Deeplink/URL không hợp lệ") }
                require(uri.isAbsolute && !uri.scheme.isNullOrBlank()) { "Deeplink/URL phải có scheme, ví dụ https:// hoặc myapp://" }
                LaunchPlan(pkg, deeplink = url)
            }
            else -> throw ActionException("Cách mở ứng dụng không hỗ trợ: " + mode)
        }
    }

    /** Null means use the package's launcher; deeplinks are always scoped to the selected app. */
    fun intent(plan: LaunchPlan): Intent? = when {
        plan.deeplink != null -> Intent(Intent.ACTION_VIEW, Uri.parse(plan.deeplink))
            .setPackage(plan.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        plan.activity.isNotEmpty() -> Intent().setComponent(ComponentName(plan.packageName,
            if (plan.activity.startsWith(".")) plan.packageName + plan.activity else plan.activity))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        else -> null
    }
}
