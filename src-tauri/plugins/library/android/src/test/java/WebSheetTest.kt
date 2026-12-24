package com.readmax.library

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class WebSheetTest {
    @Test
    fun aPhoneOnItsSideGetsASideSheet() {
        // Pixel 8: 412 dp upright, 915 dp on its side.
        assertTrue(412 < WebSheet.sideSheetFrom(412))
        assertTrue(915 >= WebSheet.sideSheetFrom(412))
    }

    @Test
    fun anUprightTabletKeepsTheBottomSheet() {
        assertTrue(800 < WebSheet.sideSheetFrom(800))
        assertTrue(1280 >= WebSheet.sideSheetFrom(800))
    }

    @Test
    fun onlyASearchIsASearch() {
        assertEquals(true, WebTab.isSearch("https://www.google.com/search?q=a"))
        assertEquals(false, WebTab.isSearch("https://myaccount.google.com/permissions"))
    }
}
