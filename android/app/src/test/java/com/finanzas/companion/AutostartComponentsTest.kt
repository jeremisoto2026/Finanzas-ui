package com.finanzas.companion

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class AutostartComponentsTest {
    @Test
    fun oppoFamilyTriesTheColorOsScreens() {
        for (brand in listOf("OPPO", "realme", "OnePlus")) {
            val packages = autostartComponentsFor(brand).map { it.first }
            assertTrue(brand, packages.contains("com.coloros.safecenter"))
        }
    }

    @Test
    fun xiaomiUsesTheMiuiAutostartScreen() {
        assertEquals(
            "com.miui.permcenter.autostart.AutoStartManagementActivity",
            autostartComponentsFor(" Xiaomi ").single().second
        )
    }

    @Test
    fun unknownBrandsFallBackToAppDetails() {
        assertTrue(autostartComponentsFor("samsung").isEmpty())
        assertTrue(autostartComponentsFor(null).isEmpty())
    }
}
