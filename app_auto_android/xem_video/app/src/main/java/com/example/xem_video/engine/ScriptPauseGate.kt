package com.example.xem_video.engine

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Job
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.delay
import kotlinx.coroutines.selects.select
import kotlinx.coroutines.withTimeoutOrNull

/** Cooperative pause: a running card finishes; the coroutine, variables and stack stay alive. */
class ScriptPauseGate {
    private val lock = Any()
    private var requested = false
    private var reached = CompletableDeferred<Unit>()
    private var released = CompletableDeferred<Unit>()

    fun request() = synchronized(lock) {
        if (!requested) {
            requested = true
            reached = CompletableDeferred()
            released = CompletableDeferred()
        }
    }
    fun resume() = synchronized(lock) {
        requested = false
        released.complete(Unit)
    }
    suspend fun checkpoint() {
        while (true) {
            currentCoroutineContext().ensureActive()
            val signal = synchronized(lock) {
                if (!requested) return
                reached.complete(Unit)
                released
            }
            signal.await()
        }
    }
    suspend fun ready(job: Job?): Boolean {
        if (job == null || !job.isActive) return true
        val signal = synchronized(lock) { reached }
        return withTimeoutOrNull(200) {
            select<Unit> { signal.onAwait { }; job.onJoin { } }
            true
        } ?: false
    }
    suspend fun waitMs(ms: Long, wait: suspend (Long) -> Unit = { delay(it) }) {
        var remaining = ms
        do {
            checkpoint()
            val slice = minOf(remaining, 100L)
            wait(slice)
            remaining -= slice
        } while (remaining > 0)
        checkpoint()
    }
}
