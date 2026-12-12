package com.example.xem_video.network

import android.app.Activity
import android.os.Bundle
import android.net.VpnService
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import android.widget.Toast

class VpnPermissionActivity: ComponentActivity() {
    private val permission = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) {
        Toast.makeText(this, if (it.resultCode == Activity.RESULT_OK) "Đã cấp VPN. Chạy lại kịch bản để đặt proxy." else "VPN chưa được cấp quyền", Toast.LENGTH_LONG).show()
        finish()
    }
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val intent = VpnService.prepare(this)
        if (intent == null) finish() else permission.launch(intent)
    }
}
