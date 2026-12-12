package com.example.xem_video.network

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.concurrent.TimeUnit

class ScenarioRunClient {
    private val client=OkHttpClient.Builder().addInterceptor(BackendAccess.interceptor)
        .followRedirects(false).followSslRedirects(false).callTimeout(10,TimeUnit.SECONDS).build()
    suspend fun next(base: String,device: String): JSONObject? = request(base,"/api/v1/runs/next/"+android.net.Uri.encode(device)).optJSONObject("run")
    suspend fun status(base: String,id: String): String = request(base,"/api/v1/runs/"+id).getString("status")
    suspend fun heartbeat(base: String,id: String,device: String): String =
        request(base,"/api/v1/runs/"+id+"/heartbeat",JSONObject().put("device_id",device)).getString("status")
    suspend fun report(base: String,id: String,device: String,status: String,message: String) {
        request(base,"/api/v1/runs/"+id+"/report",JSONObject().put("device_id",device).put("status",status).put("message",message.take(2000)))
    }
    private suspend fun request(base: String,path: String,body: JSONObject?=null): JSONObject = withContext(Dispatchers.IO) {
        val origin=if(base.startsWith("http://") || base.startsWith("https://")) base.trimEnd('/') else "http://"+base.trimEnd('/')
        val builder=Request.Builder().url(origin+path)
        if(body!=null) builder.post(body.toString().toRequestBody("application/json".toMediaType()))
        client.newCall(builder.build()).execute().use {
            check(it.isSuccessful) { "Run API HTTP "+it.code }
            JSONObject(it.body?.string() ?: error("Run API không có dữ liệu"))
        }
    }
}
