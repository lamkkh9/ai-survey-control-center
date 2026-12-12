package com.example.xem_video

import android.app.Activity
import android.os.Bundle
import android.widget.TextView

class DeeplinkFixtureActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        lastUri = intent.dataString
        instance = this
        setContentView(TextView(this).apply { text = "DEEPLINK TEST" })
    }
    override fun onDestroy() { instance = null; super.onDestroy() }
    companion object {
        @Volatile var lastUri: String? = null
        @Volatile var instance: DeeplinkFixtureActivity? = null
    }
}
