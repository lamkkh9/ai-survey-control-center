package com.example.xem_video.engine

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import android.view.accessibility.AccessibilityNodeInfo
import kotlinx.coroutines.delay
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** No root: navigate system-owned Settings and verify the action is accepted. OEM labels may differ. */
object UiSystemActions {
    private fun find(node: AccessibilityNodeInfo?,labels: Set<String>): AccessibilityNodeInfo? {
        if(node==null) return null
        val text=node.text?.toString()?.trim()?.lowercase().orEmpty()
        val desc=node.contentDescription?.toString()?.trim()?.lowercase().orEmpty()
        if(text in labels || desc in labels) return node
        for(i in 0 until node.childCount) find(node.getChild(i),labels)?.let { return it }
        return null
    }
    private suspend fun button(s: AccessibilityService,labels: Set<String>,timeout: Long=10000): AccessibilityNodeInfo {
        val until=System.currentTimeMillis()+timeout
        do { find(s.rootInActiveWindow,labels)?.let { return it }; delay(250) } while(System.currentTimeMillis()<until)
        throw ActionException("Không tìm thấy nút hệ thống: "+labels.joinToString("/"))
    }
    private fun click(node: AccessibilityNodeInfo) {
        var n: AccessibilityNodeInfo?=node
        while(n!=null && !n.isClickable) n=n.parent
        if(n==null || !n.isEnabled || !n.performAction(AccessibilityNodeInfo.ACTION_CLICK)) throw ActionException("Android từ chối thao tác hệ thống")
    }
    suspend fun execute(type: String,cfg: Map<String,Any>,s: AccessibilityService) = withContext(Dispatchers.Main) {
        if(type=="KILL_ALL_APPS") {
            if(!s.performGlobalAction(AccessibilityService.GLOBAL_ACTION_RECENTS)) throw ActionException("Không mở được Recents")
            val labels=setOf("đóng tất cả","xóa tất cả","xoá tất cả","close all","clear all","dismiss all")
            var found=find(s.rootInActiveWindow,labels)
            repeat(8) {
                if(found==null) {
                    val root=s.rootInActiveWindow
                    root?.performAction(AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD)
                    delay(400); found=find(s.rootInActiveWindow,labels)
                }
            }
            click(found ?: button(s,labels,3000)); delay(500)
            if(!s.performGlobalAction(AccessibilityService.GLOBAL_ACTION_HOME)) throw ActionException("Không quay về Home")
            return@withContext
        }
        val pkg=cfg["package"]?.toString()?.takeIf { Regex("[A-Za-z0-9_]+(\\.[A-Za-z0-9_]+)+").matches(it) } ?: throw ActionException("Package không hợp lệ")
        if(pkg==s.packageName) throw ActionException("Không thể xóa/dừng chính automation service")
        s.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+pkg)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        delay(500)
        if(type=="KILL_APP") {
            val labels=setOf("buộc dừng","force stop","buộc dừng ứng dụng")
            val stop=button(s,labels)
            // Already disabled means already stopped.
            if(!stop.isEnabled && stop.parent?.isEnabled!=true) return@withContext
            click(stop); delay(300)
            click(button(s,setOf("ok","đồng ý","buộc dừng","force stop"),3000))
            delay(500)
            val after=button(s,labels,3000)
            if(after.isEnabled && (after.isClickable || after.parent?.isEnabled==true)) throw ActionException("Chưa xác nhận ứng dụng đã bị buộc dừng")
        } else {
            click(button(s,setOf("lưu trữ","storage","storage & cache","bộ nhớ","mức sử dụng dung lượng lưu trữ","storage usage","lưu trữ và bộ nhớ đệm")))
            delay(400)
            val labels=if(type=="CLEAR_APP_CACHE") setOf("xóa bộ nhớ đệm","xoá bộ nhớ đệm","clear cache") else setOf("xóa dữ liệu","xoá dữ liệu","clear data","clear storage","xóa bộ nhớ","xoá bộ nhớ")
            val clear=button(s,labels)
            if(!clear.isEnabled && clear.parent?.isEnabled!=true) return@withContext
            click(clear); delay(400)
            if(type=="CLEAR_APP_DATA") {
                find(s.rootInActiveWindow,setOf("xóa tất cả dữ liệu","clear all data","delete all data"))?.let { click(it); delay(300) }
                click(button(s,setOf("ok","đồng ý","xóa","xoá","delete"),3000)); delay(500)
            }
        }
        s.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK)
    }
}
