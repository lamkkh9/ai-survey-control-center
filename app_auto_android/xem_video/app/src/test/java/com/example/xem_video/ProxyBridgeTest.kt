package com.example.xem_video

import com.example.xem_video.network.ProxyBridge
import com.example.xem_video.network.ProxySpec
import org.junit.Test
import org.junit.Assert.*
import java.net.*
import java.io.*
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

class ProxyBridgeTest {
    private fun connectLocal(port: Int): Socket {
        val socket=Socket("127.0.0.1",port).apply { soTimeout=3000 }
        val output=DataOutputStream(socket.getOutputStream()); val input=DataInputStream(socket.getInputStream())
        output.write(byteArrayOf(5,1,0)); output.flush()
        assertEquals(5,input.readUnsignedByte()); assertEquals(0,input.readUnsignedByte())
        val domain="example.test".toByteArray()
        output.write(byteArrayOf(5,1,0,3,domain.size.toByte())+domain); output.writeShort(443); output.flush()
        val reply=ByteArray(10); input.readFully(reply)
        assertEquals(0,reply[1].toInt())
        return socket
    }
    @Test fun httpConnectCredentialsAndDuplex() {
        val server=ServerSocket(0,1,InetAddress.getByName("127.0.0.1")); val executor=Executors.newSingleThreadExecutor()
        val received=executor.submit<String> {
            server.accept().use { socket ->
                socket.soTimeout=3000
                val header=StringBuilder()
                while(!header.endsWith("\r\n\r\n")) header.append(socket.getInputStream().read().toChar())
                socket.getOutputStream().write("HTTP/1.1 200 Connection established\r\n\r\n".toByteArray())
                val payload=ByteArray(4); DataInputStream(socket.getInputStream()).readFully(payload)
                socket.getOutputStream().write(payload); socket.getOutputStream().flush()
                header.toString()
            }
        }
        try {
            ProxyBridge(ProxySpec("127.0.0.1",server.localPort,"http","u","p")).use { bridge ->
                connectLocal(bridge.port).use { socket ->
                    socket.getOutputStream().write("ping".toByteArray()); socket.getOutputStream().flush()
                    val data=ByteArray(4); DataInputStream(socket.getInputStream()).readFully(data)
                    assertEquals("ping",data.toString(Charsets.UTF_8))
                }
                val header=received.get(3,TimeUnit.SECONDS)
                assertTrue(header.startsWith("CONNECT example.test:443 HTTP/1.1"))
                assertTrue(header.contains("Proxy-Authorization: Basic dTpw"))
            }
        } finally { server.close(); executor.shutdownNow() }
    }
    @Test fun socks5ConnectNegotiationAndDuplex() {
        val server=ServerSocket(0,1,InetAddress.getByName("127.0.0.1")); val executor=Executors.newSingleThreadExecutor()
        val result=executor.submit {
            server.accept().use { socket ->
                socket.soTimeout=3000
                val input=DataInputStream(socket.getInputStream()); val output=DataOutputStream(socket.getOutputStream())
                assertEquals(5,input.readUnsignedByte()); assertEquals(1,input.readUnsignedByte()); assertEquals(0,input.readUnsignedByte())
                output.write(byteArrayOf(5,0)); output.flush()
                assertEquals(5,input.readUnsignedByte()); assertEquals(1,input.readUnsignedByte()); assertEquals(0,input.readUnsignedByte()); assertEquals(3,input.readUnsignedByte())
                val host=ByteArray(input.readUnsignedByte()); input.readFully(host)
                assertEquals("example.test",host.toString(Charsets.UTF_8)); assertEquals(443,input.readUnsignedShort())
                output.write(byteArrayOf(5,0,0,1,127,0,0,1,0,0)); output.flush()
                val payload=ByteArray(4); input.readFully(payload); output.write(payload); output.flush()
            }
        }
        try {
            ProxyBridge(ProxySpec("127.0.0.1",server.localPort,"socks5")).use { bridge ->
                connectLocal(bridge.port).use { socket ->
                    socket.getOutputStream().write("ping".toByteArray()); socket.getOutputStream().flush()
                    val data=ByteArray(4); DataInputStream(socket.getInputStream()).readFully(data)
                    assertEquals("ping",data.toString(Charsets.UTF_8))
                }
                result.get(3,TimeUnit.SECONDS)
            }
        } finally { server.close(); executor.shutdownNow() }
    }
}
