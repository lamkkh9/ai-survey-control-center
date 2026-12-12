package com.example.xem_video

import android.app.Activity
import android.os.Bundle
import android.text.InputType
import android.view.View
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView

/** Synthetic six-input OTP screen, included only in debug APKs. */
class OtpFixtureActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val layout = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        layout.addView(TextView(this).apply { text = "Kiểm thử sáu ô OTP giả" })
        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        for (index in 1..6) {
            row.addView(EditText(this).apply {
                id = R.id.otp_input
                contentDescription = "otp-slot-$index"
                inputType = InputType.TYPE_CLASS_NUMBER
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_YES
                isSingleLine = true
            }, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        }
        layout.addView(row)
        setContentView(layout)
    }
}
