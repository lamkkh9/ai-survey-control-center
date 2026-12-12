package com.example.xem_video

import com.example.xem_video.engine.XPathSelection
import org.junit.Assert.*
import org.junit.Test

class XPathSelectionTest {
    private val inputs = (1..6).map { "input-$it" }

    @Test fun wrappedPositionsSelectEachOtpInput() {
        for (position in 1..6) {
            val selector = XPathSelection.parse("(//android.widget.EditText)[$position]")
            assertEquals("//android.widget.EditText", selector.query)
            assertEquals(listOf("input-$position"), selector.select(inputs))
        }
    }

    @Test fun bareAndFilteredPositionsAreSupported() {
        for (query in listOf("//android.widget.EditText[3]", "(//android.widget.EditText)[ 3 ]", "xpath:(//android.widget.EditText)[3]")) {
            assertEquals(listOf("input-3"), XPathSelection.parse(query).select(inputs))
        }
        val filtered = "//android.widget.EditText[@enabled='true']"
        assertEquals(filtered, XPathSelection.parse("($filtered)[2]").query)
        assertEquals(filtered, XPathSelection.parse("$filtered[2]").query)
    }

    @Test fun noPositionKeepsAllMatchesAndOutOfRangeNeverSelectsFirst() {
        assertEquals(inputs, XPathSelection.parse("//android.widget.EditText").select(inputs))
        assertEquals(emptyList<String>(), XPathSelection.parse("(//android.widget.EditText)[7]").select(inputs))
        assertEquals(emptyList<String>(), XPathSelection.parse("(//android.widget.EditText)[1]").select(emptyList<String>()))
    }

    @Test fun invalidPositionsFailInsteadOfSelectingAnotherInput() {
        for (position in listOf("0", "-1", "99999999999999999999")) {
            assertThrows(IllegalArgumentException::class.java) { XPathSelection.parse("(//android.widget.EditText)[$position]") }
        }
    }
}
