package com.volanteplus.loterias.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import com.volanteplus.loterias.domain.model.Lottery

private fun colorScheme(lottery: Lottery, dark: Boolean): ColorScheme {
    val brand = brandColors(lottery, dark)
    return if (dark) {
        darkColorScheme(
            primary = brand.primary,
            onPrimary = brand.onPrimary,
            primaryContainer = brand.primaryContainer,
            onPrimaryContainer = brand.onPrimaryContainer,
            secondary = AmberSecondaryDark,
            onSecondary = AmberOnSecondaryDark,
            secondaryContainer = AmberSecondaryContainerDark,
            onSecondaryContainer = AmberOnSecondaryContainerDark,
            tertiary = TealTertiaryDark,
            onTertiary = TealOnTertiaryDark,
            tertiaryContainer = TealTertiaryContainerDark,
            onTertiaryContainer = TealOnTertiaryContainerDark,
            error = ErrorRedDark,
            onError = OnErrorRedDark,
            errorContainer = ErrorContainerRedDark,
            onErrorContainer = OnErrorContainerRedDark,
            background = DarkNeutrals.surface,
            onBackground = DarkNeutrals.onSurface,
            surface = DarkNeutrals.surface,
            surfaceContainerLowest = DarkNeutrals.surfaceContainerLowest,
            surfaceContainerLow = DarkNeutrals.surfaceContainerLow,
            surfaceContainer = DarkNeutrals.surfaceContainer,
            surfaceContainerHigh = DarkNeutrals.surfaceContainerHigh,
            surfaceContainerHighest = DarkNeutrals.surfaceContainerHighest,
            onSurface = DarkNeutrals.onSurface,
            surfaceVariant = DarkNeutrals.surfaceVariant,
            onSurfaceVariant = DarkNeutrals.onSurfaceVariant,
            outline = DarkNeutrals.outline,
            outlineVariant = DarkNeutrals.outlineVariant,
        )
    } else {
        lightColorScheme(
            primary = brand.primary,
            onPrimary = brand.onPrimary,
            primaryContainer = brand.primaryContainer,
            onPrimaryContainer = brand.onPrimaryContainer,
            secondary = AmberSecondary,
            onSecondary = AmberOnSecondary,
            secondaryContainer = AmberSecondaryContainer,
            onSecondaryContainer = AmberOnSecondaryContainer,
            tertiary = TealTertiary,
            onTertiary = TealOnTertiary,
            tertiaryContainer = TealTertiaryContainer,
            onTertiaryContainer = TealOnTertiaryContainer,
            error = ErrorRed,
            onError = OnErrorRed,
            errorContainer = ErrorContainerRed,
            onErrorContainer = OnErrorContainerRed,
            background = LightNeutrals.surface,
            onBackground = LightNeutrals.onSurface,
            surface = LightNeutrals.surface,
            surfaceContainerLowest = LightNeutrals.surfaceContainerLowest,
            surfaceContainerLow = LightNeutrals.surfaceContainerLow,
            surfaceContainer = LightNeutrals.surfaceContainer,
            surfaceContainerHigh = LightNeutrals.surfaceContainerHigh,
            surfaceContainerHighest = LightNeutrals.surfaceContainerHighest,
            onSurface = LightNeutrals.onSurface,
            surfaceVariant = LightNeutrals.surfaceVariant,
            onSurfaceVariant = LightNeutrals.onSurfaceVariant,
            outline = LightNeutrals.outline,
            outlineVariant = LightNeutrals.outlineVariant,
        )
    }
}

@Composable
fun VolantePlusTheme(
    lottery: Lottery = Lottery.MEGA_SENA,
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    MaterialTheme(
        colorScheme = colorScheme(lottery, darkTheme),
        typography = VolanteTypography,
        content = content,
    )
}
