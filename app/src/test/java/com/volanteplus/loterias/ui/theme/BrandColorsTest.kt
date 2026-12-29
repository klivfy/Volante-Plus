package com.volanteplus.loterias.ui.theme

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import com.volanteplus.loterias.domain.model.Lottery
import org.junit.Assert.assertTrue
import org.junit.Test

class BrandColorsTest {

    private fun contrast(a: Color, b: Color): Float {
        val (light, dark) = listOf(a.luminance(), b.luminance()).sortedDescending()
        return (light + 0.05f) / (dark + 0.05f)
    }

    @Test
    fun `cores de cada loteria passam em WCAG AA nos dois temas`() {
        for (lottery in Lottery.entries) {
            for (dark in listOf(false, true)) {
                val brand = brandColors(lottery, dark)
                val neutrals = if (dark) DarkNeutrals else LightNeutrals
                val pairs = listOf(
                    brand.onPrimary to brand.primary,
                    brand.onPrimaryContainer to brand.primaryContainer,
                    brand.primary to neutrals.surface,
                    brand.primary to neutrals.surfaceContainerHighest,
                )
                for ((text, background) in pairs) {
                    assertTrue("$lottery, escuro=$dark", contrast(text, background) >= 4.5f)
                }
            }
        }
    }
}
