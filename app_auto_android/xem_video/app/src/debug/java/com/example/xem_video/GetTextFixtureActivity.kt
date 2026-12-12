package com.example.xem_video

import android.app.Activity
import android.os.Bundle
import android.view.View
import android.widget.*

/** Only present in debug builds; no exported entry point or normal user control. */
class GetTextFixtureActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val layout = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        layout.addView(TextView(this).apply { id = R.id.outside_text_match; text = "OUTSIDE_LOCATOR"; textSize = 24f })
        listOf("same", "same", "other", "").forEach { value ->
            layout.addView(TextView(this).apply {
                id = R.id.get_text_match
                text = value
                textSize = 24f
                minimumHeight = 100
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_YES
            })
        }
        layout.addView(Button(this).apply { id = R.id.get_text_match; text = "WRONG_CLASS" })
        setContentView(layout)
    }
}
