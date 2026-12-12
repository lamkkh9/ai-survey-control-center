package com.example.xem_video.network

import android.app.Application
import android.content.Context
import android.content.SharedPreferences
import okhttp3.Interceptor

class BackendApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        BackendAccess.initialize(this)
        com.example.xem_video.engine.LiveDiagnostics.configure(this)
        com.example.xem_video.engine.LiveDiagnostics.enabled =
            (applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0
        com.example.xem_video.engine.LiveDiagnostics.emit("Ứng dụng sẵn sàng cho bộ theo dõi", false, false)
    }
}

/** Device key is scoped to backend clients; scenario HTTP requests never use it. */
object BackendAccess {
    private var preferences: SharedPreferences? = null
    fun initialize(context: Context) {
        preferences = context.applicationContext.getSharedPreferences("backend-access", Context.MODE_PRIVATE)
    }
    fun key(): String = preferences?.getString("device-key", "").orEmpty()
    fun save(key: String) { preferences?.edit()?.putString("device-key", key.trim())?.apply() }
    val interceptor = Interceptor { chain ->
        val request = chain.request().newBuilder()
        key().takeIf { it.isNotBlank() }?.let { request.header("X-Device-Key", it) }
        chain.proceed(request.build())
    }
}
