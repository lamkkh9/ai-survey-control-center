package com.example.xem_video.engine

import kotlin.random.Random

data class SwipePoints(val startX: Float,val startY: Float,val endX: Float,val endY: Float)
object MotionGeometry {
    fun random(width: Float,height: Float,direction: String,rng: Random=Random.Default): SwipePoints {
        require(width>0 && height>0)
        val vertical=direction in setOf("up","down")
        require(vertical || direction in setOf("left","right")) { "Hướng vuốt không hợp lệ" }
        val axis=if(vertical) height else width
        val cross=if(vertical) width else height
        val backwards=direction in setOf("up","left")
        val start=axis*(if(backwards) .75f+rng.nextFloat()*.17f else .08f+rng.nextFloat()*.17f)
        val end=(start+(if(backwards) -1 else 1)*axis*2/3).coerceIn(axis*.08f,axis*.92f)
        val startCross=cross*(.08f+rng.nextFloat()*.84f)
        val endCross=(startCross+(rng.nextFloat()*2-1)*cross*.05f).coerceIn(cross*.08f,cross*.92f)
        return if(vertical) SwipePoints(startCross,start,endCross,end) else SwipePoints(start,startCross,end,endCross)
    }
}
