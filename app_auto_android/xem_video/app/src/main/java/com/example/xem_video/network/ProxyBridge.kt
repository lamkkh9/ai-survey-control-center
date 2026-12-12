package com.example.xem_video.network

import java.io.Closeable
import java.io.DataInputStream
import java.io.DataOutputStream
import java.net.*
import java.util.Base64
import java.util.concurrent.Executors
import java.util.concurrent.ConcurrentHashMap

data class ProxySpec(val host: String,val port: Int,val type: String,val user: String="",val password: String="")
/** Loopback SOCKS5 server. Outbound sockets live in the VPN-excluded app UID. */
class ProxyBridge(private val spec: ProxySpec): Closeable {
    private val executor=Executors.newCachedThreadPool()
    private val listener=ServerSocket(0,32,InetAddress.getByName("127.0.0.1"))
    private val sockets=ConcurrentHashMap.newKeySet<Closeable>()
    @Volatile private var closed=false
    val port: Int get()=listener.localPort
    init { executor.submit { while(!closed) try { val s=listener.accept(); sockets.add(s); executor.submit { serve(s) } } catch(_: Exception) { if(!closed) close() } } }
    private fun readAddress(input: DataInputStream,type: Int): Pair<String,ByteArray> {
        val bytes=when(type) { 1 -> ByteArray(4); 4 -> ByteArray(16); 3 -> ByteArray(input.readUnsignedByte()); else -> error("SOCKS address type") }
        input.readFully(bytes)
        val host=if(type==3) bytes.toString(Charsets.UTF_8) else InetAddress.getByAddress(bytes).hostAddress!!
        return host to (if(type==3) byteArrayOf(bytes.size.toByte())+bytes else bytes)
    }
    private fun upstream(): Socket {
        val s=Socket(); sockets.add(s); s.soTimeout=15000
        try { s.connect(InetSocketAddress(spec.host,spec.port),10000); return s } catch(e: Exception) { sockets.remove(s); s.close(); throw e }
    }
    private fun negotiate(s: Socket) {
        val input=DataInputStream(s.getInputStream()); val out=DataOutputStream(s.getOutputStream())
        val auth=spec.user.isNotEmpty()
        out.write(byteArrayOf(5,1,if(auth) 2 else 0)); out.flush()
        require(input.readUnsignedByte()==5); val selected=input.readUnsignedByte()
        if(selected==2 && auth) {
            val user=spec.user.toByteArray(Charsets.UTF_8); val pass=spec.password.toByteArray(Charsets.UTF_8)
            require(user.size in 1..255 && pass.size<=255)
            out.write(byteArrayOf(1,user.size.toByte())+user+byteArrayOf(pass.size.toByte())+pass); out.flush()
            require(input.readUnsignedByte()==1 && input.readUnsignedByte()==0) { "Proxy authentication failed" }
        } else require(selected==0 && !auth) { "Proxy authentication not supported" }
    }
    private fun serve(local: Socket) {
        var remote: Socket?=null
        try {
            local.soTimeout=15000
            val input=DataInputStream(local.getInputStream()); val out=DataOutputStream(local.getOutputStream())
            require(input.readUnsignedByte()==5)
            val methods=ByteArray(input.readUnsignedByte()); input.readFully(methods)
            if(0.toByte() !in methods) { out.write(byteArrayOf(5,0xff.toByte())); out.flush(); return }
            out.write(byteArrayOf(5,0)); out.flush()
            require(input.readUnsignedByte()==5); val command=input.readUnsignedByte(); require(input.readUnsignedByte()==0)
            val atyp=input.readUnsignedByte(); val (host,addr)=readAddress(input,atyp); val targetPort=input.readUnsignedShort()
            if(command==3) {
                if(spec.type!="socks5") { out.write(byteArrayOf(5,7,0,1,0,0,0,0,0,0)); out.flush(); return }
                remote=upstream(); negotiate(remote)
                udp(local,remote,out)
                return
            }
            require(command==1)
            remote=upstream()
            if(spec.type=="socks5") {
                negotiate(remote)
                val rout=DataOutputStream(remote.getOutputStream())
                rout.write(byteArrayOf(5,1,0,atyp.toByte())+addr); rout.writeShort(targetPort); rout.flush()
                val rin=DataInputStream(remote.getInputStream())
                require(rin.readUnsignedByte()==5 && rin.readUnsignedByte()==0) { "Proxy CONNECT failed" }
                rin.readUnsignedByte(); readAddress(rin,rin.readUnsignedByte()); rin.readUnsignedShort()
            } else {
                val authority=if(host.contains(":")) "[$host]:$targetPort" else "$host:$targetPort"
                val auth=if(spec.user.isNotEmpty()) "Proxy-Authorization: Basic "+Base64.getEncoder().encodeToString((spec.user+":"+spec.password).toByteArray(Charsets.UTF_8))+"\r\n" else ""
                remote.getOutputStream().write(("CONNECT "+authority+" HTTP/1.1\r\nHost: "+authority+"\r\n"+auth+"\r\n").toByteArray(Charsets.ISO_8859_1))
                remote.getOutputStream().flush()
                val header=StringBuilder()
                while(!header.endsWith("\r\n\r\n") && header.length<16384) { val b=remote.getInputStream().read(); require(b>=0); header.append(b.toChar()) }
                require(header.toString().lineSequence().first().split(" ").getOrNull(1)=="200") { "HTTP proxy refused CONNECT" }
            }
            out.write(byteArrayOf(5,0,0,1,127,0,0,1,0,0)); out.flush()
            local.soTimeout=0; remote.soTimeout=0
            val upstreamSocket=remote
            val forward=executor.submit { try { local.getInputStream().copyTo(upstreamSocket.getOutputStream()); upstreamSocket.shutdownOutput() } catch(_: Exception) { local.close(); upstreamSocket.close() } }
            try { remote.getInputStream().copyTo(local.getOutputStream()) } finally { forward.cancel(true) }
        } catch(_: Exception) {
            try { local.getOutputStream().write(byteArrayOf(5,1,0,1,0,0,0,0,0,0)) } catch(_: Exception) {}
        } finally { sockets.remove(local); local.close(); remote?.let { sockets.remove(it); it.close() } }
    }
    private fun udp(local: Socket,control: Socket,out: DataOutputStream) {
        val rout=DataOutputStream(control.getOutputStream())
        rout.write(byteArrayOf(5,3,0,1,0,0,0,0,0,0)); rout.flush()
        val rin=DataInputStream(control.getInputStream())
        require(rin.readUnsignedByte()==5 && rin.readUnsignedByte()==0); rin.readUnsignedByte()
        var host=readAddress(rin,rin.readUnsignedByte()).first
        val port=rin.readUnsignedShort()
        if(InetAddress.getByName(host).isAnyLocalAddress) host=spec.host
        val relay=DatagramSocket(); val incoming=DatagramSocket(InetSocketAddress("127.0.0.1",0))
        sockets.add(relay); sockets.add(incoming)
        try {
            relay.connect(InetAddress.getByName(host),port); relay.soTimeout=1000; incoming.soTimeout=1000
            out.write(byteArrayOf(5,0,0,1,127,0,0,1)); out.writeShort(incoming.localPort); out.flush()
            local.soTimeout=0
            val client=java.util.concurrent.atomic.AtomicReference<SocketAddress?>()
            val send=executor.submit {
                val bytes=ByteArray(65535)
                while(!local.isClosed && !closed) try {
                    val p=DatagramPacket(bytes,bytes.size); incoming.receive(p)
                    if(p.address.isLoopbackAddress) { client.set(p.socketAddress); relay.send(DatagramPacket(p.data,p.length)) }
                } catch(_: SocketTimeoutException) {} catch(_: Exception) { break }
            }
            val receive=executor.submit {
                val bytes=ByteArray(65535)
                while(!local.isClosed && !closed) try {
                    val p=DatagramPacket(bytes,bytes.size); relay.receive(p)
                    client.get()?.let { incoming.send(DatagramPacket(p.data,p.length,it)) }
                } catch(_: SocketTimeoutException) {} catch(_: Exception) { break }
            }
            try { while(local.getInputStream().read()!=-1) {} } finally { local.close(); send.cancel(true); receive.cancel(true) }
        } finally { sockets.remove(relay); sockets.remove(incoming); relay.close(); incoming.close() }
    }
    override fun close() {
        if(closed) return
        closed=true; listener.close(); sockets.forEach { try { it.close() } catch(_: Exception) {} }; sockets.clear(); executor.shutdownNow()
    }
}
