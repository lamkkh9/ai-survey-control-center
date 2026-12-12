package com.example.xem_video.network

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.VpnService
import android.os.ParcelFileDescriptor
import android.os.Build
import com.example.xem_video.MainActivity
import com.example.xem_video.engine.*
import hev.htproxy.TProxyService
import kotlinx.coroutines.*
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import okhttp3.OkHttpClient
import java.io.File
import java.net.Proxy
import java.net.InetSocketAddress
import java.util.concurrent.TimeUnit
import org.json.JSONObject

class ProxyVpnService: VpnService() {
    private val scope=CoroutineScope(SupervisorJob()+Dispatchers.IO)
    private var tun: ParcelFileDescriptor?=null
    private var bridge: ProxyBridge?=null
    private var configFile: File?=null
    private var tunnelJob: Job?=null
    override fun onStartCommand(intent: Intent?,flags: Int,startId: Int): Int {
        if(intent?.action=="STOP") { tunnelJob?.cancel(); shutdown(); stopSelf(); return START_NOT_STICKY }
        val completion=pending
        foreground()
        val previous=tunnelJob
        previous?.cancel()
        tunnelJob=scope.launch {
            previous?.join()
            try {
                shutdown()
                val specObj=JSONObject(intent?.getStringExtra("spec") ?: error("Thiếu proxy"))
                val spec=ProxySpec(specObj.getString("host"),specObj.getInt("port"),specObj.getString("type"),specObj.optString("user"),specObj.optString("password"))
                val local=ProxyBridge(spec); bridge=local
                // Verify the upstream before replacing the device's network.
                val probe=OkHttpClient.Builder().proxy(Proxy(Proxy.Type.SOCKS,InetSocketAddress("127.0.0.1",local.port))).callTimeout(15,TimeUnit.SECONDS).build()
                probe.newCall(okhttp3.Request.Builder().url("https://connectivitycheck.gstatic.com/generate_204").build()).execute().use {
                    require(it.code==204) { "Proxy không vượt qua kiểm tra kết nối" }
                }
                val fd=Builder().setSession("Scenario Proxy").setMtu(1500)
                    .addAddress("198.18.0.1",32).addAddress("fc00::1",128)
                    .addRoute("0.0.0.0",0).addRoute("::",0).addDnsServer("198.18.0.2")
                    .addDisallowedApplication(packageName).establish() ?: error("Android từ chối tạo VPN")
                tun=fd
                val file=File(filesDir,"scenario-vpn.yml")
                file.writeText("tunnel:\n  mtu: 1500\n  ipv4: 198.18.0.1\n  ipv6: 'fc00::1'\nsocks5:\n  address: 127.0.0.1\n  port: "+local.port+"\n  udp: 'udp'\nmapdns:\n  address: 198.18.0.2\n  port: 53\n  network: 198.19.0.0\n  netmask: 255.255.0.0\nmisc:\n  log-level: error\n  connect-timeout: 10000\n")
                configFile=file
                check(TProxyService.TProxyStartService(file.path,fd.fd)) { "Không khởi động được tun2socks" }
                delay(500)
                check(TProxyService.TProxyIsRunning()) { "tun2socks đã dừng khi khởi tạo" }
                currentPort=local.port; active=this@ProxyVpnService
                completion?.complete(Unit)
                // Keep failure visible; never retain a dead VPN while showing success.
                while(isActive) {
                    delay(1000)
                    if(!TProxyService.TProxyIsRunning()) throw IllegalStateException("VPN tunnel đã dừng")
                }
            } catch(e: CancellationException) { completion?.completeExceptionally(e); throw e } catch(e: Throwable) {
                completion?.completeExceptionally(e)
                com.example.xem_video.service.AutoClickService.addLog("Proxy VPN lỗi: "+(e.message ?: e.javaClass.simpleName))
                shutdown(); stopSelf()
            }
        }
        return START_NOT_STICKY
    }
    private fun foreground() {
        val manager=getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel("scenario-vpn","Proxy VPN",NotificationManager.IMPORTANCE_LOW))
        val stop=PendingIntent.getService(this,1,Intent(this,ProxyVpnService::class.java).setAction("STOP"),PendingIntent.FLAG_IMMUTABLE)
        startForeground(2002,android.app.Notification.Builder(this,"scenario-vpn").setSmallIcon(android.R.drawable.ic_secure)
            .setContentTitle("Proxy VPN đang hoạt động").setContentText("Ứng dụng trên thiết bị chạy qua proxy").addAction(android.R.drawable.ic_delete,"Tắt VPN",stop).build())
    }
    private fun shutdown() {
        currentPort=null
        if(active===this) active=null
        try { TProxyService.TProxyStopService() } catch(_: Throwable) {}
        tun?.close(); tun=null; bridge?.close(); bridge=null; configFile?.delete(); configFile=null
    }
    override fun onRevoke() { shutdown(); stopSelf(); super.onRevoke() }
    override fun onDestroy() { scope.cancel(); shutdown(); super.onDestroy() }
    companion object {
        private val mutex=Mutex()
        @Volatile private var pending: CompletableDeferred<Unit>?=null
        @Volatile private var currentPort: Int?=null
        @Volatile private var active: ProxyVpnService?=null
        fun httpClient(): OkHttpClient {
            val builder=OkHttpClient.Builder()
            currentPort?.let { builder.proxy(Proxy(Proxy.Type.SOCKS,InetSocketAddress("127.0.0.1",it))) }
            return builder.build()
        }
        suspend fun configure(context: Context,cfg: Map<String,Any>): CardResult = mutex.withLock {
            if(prepare(context)!=null) {
                withContext(Dispatchers.Main) { context.startActivity(Intent(context,VpnPermissionActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
                return@withLock CardResult("ERROR","Cấp quyền VPN trong hộp thoại Android rồi chạy lại kịch bản")
            }
            val host=cfg["host"]?.toString()?.trim()?.takeIf { it.isNotBlank() && it.none(Char::isWhitespace) } ?: throw ActionException("Host proxy không hợp lệ")
            val port=ScenarioValues.integer(cfg["port"],"port",1,65535).toInt()
            val type=cfg["proxyType"]?.toString() ?: "http"
            require(type in setOf("http","socks5")) { "proxyType không hợp lệ" }
            val spec=JSONObject().put("host",host).put("port",port).put("type",type).put("user",cfg["user"]?.toString().orEmpty()).put("password",cfg["pass"]?.toString().orEmpty())
            val ready=CompletableDeferred<Unit>(); pending=ready
            try {
                context.startForegroundService(Intent(context,ProxyVpnService::class.java).putExtra("spec",spec.toString()))
                withTimeout(25000) { ready.await() }
                CardResult("THANH_CONG")
            } catch(e: CancellationException) { withContext(NonCancellable) { clear(context) }; throw e } catch(e: Exception) {
                clear(context); CardResult("THAT_BAI",e.message ?: "Không kết nối được proxy")
            } finally { pending=null }
        }
        suspend fun clear(context: Context) = withContext(Dispatchers.Main) {
            active?.tunnelJob?.cancel()
            active?.shutdown()
            context.stopService(Intent(context,ProxyVpnService::class.java))
        }
    }
}
