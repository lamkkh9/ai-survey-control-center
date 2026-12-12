package com.example.xem_video.util

class DeveloperUnlockGesture {
    var count: Int = 0
        private set
    private var previousTime: Long = 0
    fun tap(now: Long): Boolean {
        count = if (now - previousTime > 2000 || now < previousTime) 1 else count + 1
        previousTime = now
        if (count < 9) return false
        count = 0
        return true
    }
}
