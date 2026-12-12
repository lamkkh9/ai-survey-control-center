package com.example.xem_video.engine

import kotlinx.coroutines.ensureActive

import android.accessibilityservice.AccessibilityService
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.os.Build
import android.view.Display
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.io.File
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlin.math.sqrt
import com.example.xem_video.service.AutoClickService

object ImageMatchers {
    fun threshold(value: Any?): Double = (value?.toString()?.toDoubleOrNull()?.takeIf { it in 1.0..100.0 }
        ?: throw ActionException("threshold phải là phần trăm trong [1,100]"))/100
    fun pixelMatches(actual: Int,hex: String,tolerance: Int=0): Boolean {
        val normalized=hex.trim().removePrefix("#")
        require(Regex("[A-Fa-f0-9]{6}").matches(normalized)) { "Màu phải có dạng #RRGGBB" }
        val expected=normalized.toInt(16)
        return listOf(16,8,0).all { kotlin.math.abs((actual shr it and 255)-(expected shr it and 255))<=tolerance }
    }
    /** Normalized correlation on a bounded sampling grid; constant patches use RGB distance. */
    fun score(frame: IntArray,fw: Int,x: Int,y: Int,template: IntArray,tw: Int,th: Int): Double {
        var count=0; var sumA=0.0; var sumB=0.0; var sumAA=0.0; var sumBB=0.0; var sumAB=0.0; var distance=0.0
        fun gray(c: Int)=((c shr 16 and 255)*0.299+(c shr 8 and 255)*0.587+(c and 255)*0.114)
        for(j in 0 until th step maxOf(1,th/16)) for(i in 0 until tw step maxOf(1,tw/16)) {
            val ca=frame[(y+j)*fw+x+i]; val cb=template[j*tw+i]
            val ga=gray(ca); val gb=gray(cb)
            count++; sumA+=ga; sumB+=gb; sumAA+=ga*ga; sumBB+=gb*gb; sumAB+=ga*gb
            distance+=(kotlin.math.abs((ca shr 16 and 255)-(cb shr 16 and 255))+
                kotlin.math.abs((ca shr 8 and 255)-(cb shr 8 and 255))+kotlin.math.abs((ca and 255)-(cb and 255)))/3.0
        }
        val va=sumAA-sumA*sumA/count; val vb=sumBB-sumB*sumB/count
        if(va<1 || vb<1) return 1-distance/(count*255)
        return ((sumAB-sumA*sumB/count)/sqrt(va*vb)).coerceIn(-1.0,1.0)
    }
}
object VisionActions {
    private val mutex=Mutex()
    private var lastCapture=0L
    private suspend fun capture(service: AccessibilityService): Bitmap = mutex.withLock {

        val remaining=500-(System.currentTimeMillis()-lastCapture)
        if(remaining>0) delay(remaining)
        val auto=service as? AutoClickService
        withContext(Dispatchers.Main) { auto?.setOverlayCaptureHidden(true) }
        try {
            delay(150)
            withTimeout(10000) {
                if (Build.VERSION.SDK_INT >= 30) AccessibilityScreenshot.capture(service)
                else com.example.xem_video.service.ScreenCaptureService.capture()
            }
        } finally { lastCapture=System.currentTimeMillis(); withContext(kotlinx.coroutines.NonCancellable + Dispatchers.Main) { auto?.setOverlayCaptureHidden(false) } }
    }
    suspend fun execute(type: String,cfg: Map<String,Any>,service: AccessibilityService) {
        val bitmap=capture(service)
        try {
            when(type) {
                "CHECK_PIXEL" -> {
                    val p=cfg["point"] as? Map<*,*> ?: throw ActionException("Thiếu point")
                    val x=ScenarioValues.integer(p["x"],"x",0,bitmap.width-1L).toInt()
                    val y=ScenarioValues.integer(p["y"],"y",0,bitmap.height-1L).toInt()
                    if(!ImageMatchers.pixelMatches(bitmap.getPixel(x,y),cfg["hex"].toString())) throw ActionException("Màu điểm ảnh không khớp")
                }
                "AI_OCR" -> {
                    val wanted=cfg["text"]?.toString()?.takeIf { it.isNotBlank() } ?: throw ActionException("Thiếu chữ cần tìm")
                    val recognizer=TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
                    try {
                        val result=withTimeout(15000) {
                            suspendCancellableCoroutine { c ->
                                recognizer.process(InputImage.fromBitmap(bitmap,0)).addOnSuccessListener { if(c.isActive) c.resume(it) }.addOnFailureListener { if(c.isActive) c.resumeWithException(it) }
                            }
                        }
                        if(!result.text.contains(wanted,ignoreCase=true)) throw ActionException("OCR không tìm thấy chữ yêu cầu")
                    } finally { recognizer.close() }
                }
                "TEMPLATE_MATCH" -> withContext(Dispatchers.Default) {
                    val name=cfg["imageName"]?.toString() ?: throw ActionException("Thiếu imageName")
                    require(name==File(name).name && name !in setOf(".","..")) { "Chỉ dùng tên file ảnh trong thư mục templates" }
                    val file=File(service.filesDir,"templates/"+name)
                    val raw=if(file.isFile) BitmapFactory.decodeFile(file.path) else service.assets.open("templates/"+name).use { BitmapFactory.decodeStream(it) }
                    val template=raw ?: throw ActionException("Ảnh mẫu không đọc được")
                    try {
                        val threshold=ImageMatchers.threshold(cfg["threshold"])
                        if(template.width>bitmap.width || template.height>bitmap.height) throw ActionException("Ảnh mẫu lớn hơn màn hình")
                        val scale=minOf(1.0,480.0/bitmap.width)
                        val frame=Bitmap.createScaledBitmap(bitmap,maxOf(1,(bitmap.width*scale).toInt()),maxOf(1,(bitmap.height*scale).toInt()),true)
                        val small=Bitmap.createScaledBitmap(template,maxOf(1,(template.width*scale).toInt()),maxOf(1,(template.height*scale).toInt()),true)
                        try {
                            val f=IntArray(frame.width*frame.height); frame.getPixels(f,0,frame.width,0,0,frame.width,frame.height)
                            val t=IntArray(small.width*small.height); small.getPixels(t,0,small.width,0,0,small.width,small.height)
                            var best=-1.0
                            for(y in 0..frame.height-small.height step 2) for(x in 0..frame.width-small.width step 2) {
                                kotlinx.coroutines.currentCoroutineContext().ensureActive()
                                best=maxOf(best,ImageMatchers.score(f,frame.width,x,y,t,small.width,small.height))
                                if(best>=threshold) return@withContext
                            }
                            throw ActionException("Không tìm thấy ảnh mẫu; điểm khớp "+best)
                        } finally { if(frame!==bitmap) frame.recycle(); if(small!==template) small.recycle() }
                    } finally { template.recycle() }
                }
            }
        } finally { bitmap.recycle() }
    }
}

