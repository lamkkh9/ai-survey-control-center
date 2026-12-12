package com.example.xem_video.engine

import kotlinx.coroutines.suspendCancellableCoroutine
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

object ScenarioHttp {
    suspend fun execute(cfg: Map<String,Any>, ctx: ExecutionContext, baseClient: OkHttpClient = OkHttpClient()): CardResult {
        val timeout=ScenarioValues.integer(cfg["timeoutMs"] ?: "10000","timeoutMs",1,120000)
        val method=cfg["method"]?.toString() ?: "GET"
        require(method in setOf("GET","POST","PUT","DELETE")) { "HTTP method không hỗ trợ" }
        val builder=Request.Builder().url(cfg["url"]?.toString() ?: throw ActionException("Thiếu URL"))
        val rows=cfg["headers"] as? List<*> ?: emptyList<Any>()
        rows.forEach {
            val h=it as? Map<*,*> ?: throw ActionException("Header không hợp lệ")
            val name=h["name"]?.toString()?.trim().orEmpty()
            if(name.isNotEmpty()) builder.addHeader(name,h["value"]?.toString().orEmpty())
        }
        val media=builder.build().header("Content-Type")?.toMediaType() ?: "application/json; charset=utf-8".toMediaType()
        when(method) {
            "GET" -> builder.get()
            "DELETE" -> builder.delete()
            else -> builder.method(method,cfg["body"]?.toString().orEmpty().toRequestBody(media))
        }
        val responseVar=cfg["responseVar"]?.toString()?.takeIf { it.isNotBlank() }?.let(ScenarioValues::target)
        val statusVar=cfg["statusVar"]?.toString()?.takeIf { it.isNotBlank() }?.let(ScenarioValues::target)
        responseVar?.let { ctx.variables[it]="" }; statusVar?.let { ctx.variables[it]="" }
        val client=baseClient.newBuilder().callTimeout(timeout,TimeUnit.MILLISECONDS).connectTimeout(timeout,TimeUnit.MILLISECONDS).readTimeout(timeout,TimeUnit.MILLISECONDS).build()
        val response=try { client.newCall(builder.build()).await() } catch(e: IOException) { return CardResult("THAT_BAI","Request thất bại: "+e.javaClass.simpleName) }
        statusVar?.let { ctx.variables[it]=response.code.toString() }
        responseVar?.let { ctx.variables[it]=response.text }
        if(response.code !in 200..299) return CardResult("THAT_BAI","HTTP "+response.code)
        val parsed=try { ScenarioValues.json(response.text) } catch(_: Exception) { null }
        ScenarioValues.extract(parsed,cfg["extract"],ctx,cfg["missingPath"] == "error")
        return CardResult("THANH_CONG")
    }
    private data class BufferedResponse(val code: Int,val text: String)
    private suspend fun Call.await(): BufferedResponse = suspendCancellableCoroutine { c ->
        c.invokeOnCancellation { cancel() }
        enqueue(object: Callback {
            override fun onFailure(call: Call,e: IOException) { if(c.isActive) c.resumeWithException(e) }
            override fun onResponse(call: Call,response: Response) {
                try {
                    val buffered=response.use {
                        val source=it.body?.source()
                        if(source!=null && source.request(4L*1024*1024+1)) throw ActionException("Phản hồi vượt 4MB")
                        BufferedResponse(it.code,source?.readUtf8().orEmpty())
                    }
                    if(c.isActive) c.resume(buffered)
                } catch(e: Exception) { if(c.isActive) c.resumeWithException(e) }
            }
        })
    }
}
