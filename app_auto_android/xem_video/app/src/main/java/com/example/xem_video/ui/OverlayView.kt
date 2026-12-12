package com.example.xem_video.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.xem_video.util.ScriptType

data class OverlayState(
    val isMinimized: Boolean = true,
    val runningPackage: String = "Chưa xác định",
    val runningLinksInfo: String = "0/0",
    val statusText: String = "Đang khởi tạo...",
    val currentScript: ScriptType = ScriptType.DEFAULT,
    val isDevModeUnlocked: Boolean = false
)

@Composable
fun OverlayComposable(
    state: OverlayState,
    onToggleMinimize: () -> Unit,
    onCloseClick: () -> Unit,
    onScriptSelect: (ScriptType) -> Unit = {},
    onDrag: (Float, Float) -> Unit
) {
    val dragModifier = Modifier.pointerInput(Unit) {
        detectDragGestures { change, dragAmount ->
            change.consume()
            onDrag(dragAmount.x, dragAmount.y)
        }
    }

    if (state.isMinimized) {
        // Minimized Floating Circle (iPhone Assistive Touch style)
        Surface(
            modifier = Modifier
                .size(56.dp)
                .then(dragModifier)
                .clip(CircleShape)
                .clickable { onToggleMinimize() },
            color = Color(0xF21E1E1E),
            border = BorderStroke(2.dp, Color(0xFF2E7D32)),
            shadowElevation = 8.dp
        ) {
            Box(
                contentAlignment = Alignment.Center,
                modifier = Modifier.fillMaxSize()
            ) {
                Text(
                    text = "🏠",
                    fontSize = 24.sp
                )
            }
        }
    } else {
        // Expanded Transparent Overlay Card
        Surface(
            modifier = Modifier
                .width(320.dp)
                .then(dragModifier)
                .clip(RoundedCornerShape(16.dp)),
            color = Color(0xEE121212),
            border = BorderStroke(1.5.dp, Color(0xFF2E7D32)),
            shadowElevation = 10.dp
        ) {
            Column(
                modifier = Modifier.padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                // Header Row
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    // Left: Home Icon Button (Minimize)
                    Box(
                        modifier = Modifier
                            .size(32.dp)
                            .clip(CircleShape)
                            .background(Color(0xFF2E7D32))
                            .clickable { onToggleMinimize() },
                        contentAlignment = Alignment.Center
                    ) {
                        Text("🏠", fontSize = 16.sp)
                    }

                    // Title
                    Text(
                        text = "Máy đào tiền",
                        color = Color.White,
                        fontWeight = FontWeight.Bold,
                        fontSize = 15.sp
                    )

                    // Right: Close "X" Button (Stop app)
                    Box(
                        modifier = Modifier
                            .size(32.dp)
                            .clip(CircleShape)
                            .background(Color(0xFFC62828))
                            .clickable { onCloseClick() },
                        contentAlignment = Alignment.Center
                    ) {
                        Text("✕", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                    }
                }

                HorizontalDivider(color = Color.DarkGray, thickness = 0.8.dp)

                // Row 1: App package đang chạy
                Column {
                    Text(
                        text = "App đang chạy:",
                        fontSize = 11.sp,
                        color = Color.Gray
                    )
                    Text(
                        text = state.runningPackage,
                        color = Color(0xFF81C784),
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 13.sp,
                        fontFamily = FontFamily.Monospace
                    )
                }

                // Row 2: Số link đang chạy
                Column {
                    Text(
                        text = "Số link đang chạy:",
                        fontSize = 11.sp,
                        color = Color.Gray
                    )
                    Text(
                        text = state.runningLinksInfo,
                        color = Color(0xFFFFB74D),
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 13.sp
                    )
                }

                // Row 3: Trạng thái của app / kịch bản
                Column {
                    Text(
                        text = "Trạng thái kịch bản:",
                        fontSize = 11.sp,
                        color = Color.Gray
                    )
                    Text(
                        text = state.statusText,
                        color = Color(0xFF4FC3F7),
                        fontWeight = FontWeight.Medium,
                        fontSize = 13.sp
                    )
                }
            }
        }
    }
}
