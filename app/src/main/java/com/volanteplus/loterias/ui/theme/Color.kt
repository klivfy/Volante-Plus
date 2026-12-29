package com.volanteplus.loterias.ui.theme

import androidx.compose.ui.graphics.Color
import com.volanteplus.loterias.domain.model.Lottery

// A cor principal é a da loteria escolhida, com os mesmos valores da web
// (web/src/theme.ts). Âmbar e teal são os papéis secundário e terciário.
data class BrandColors(
    val primary: Color,
    val onPrimary: Color,
    val primaryContainer: Color,
    val onPrimaryContainer: Color,
)

fun brandColors(lottery: Lottery, dark: Boolean): BrandColors = when (lottery) {
    Lottery.MEGA_SENA -> if (dark) {
        BrandColors(Color(0xFF40BE00), Color(0xFF0B2000), Color(0xFF0F4A00), Color(0xFFB4F1A1))
    } else {
        BrandColors(Color(0xFF216A00), Color(0xFFFFFFFF), Color(0xFFB4F1A1), Color(0xFF0A2900))
    }
    Lottery.MAIS_MILIONARIA -> if (dark) {
        BrandColors(Color(0xFF48ACFF), Color(0xFF001D36), Color(0xFF0B4B87), Color(0xFFCFE5FF))
    } else {
        BrandColors(Color(0xFF005CA9), Color(0xFFFFFFFF), Color(0xFFCFE5FF), Color(0xFF001D36))
    }
    Lottery.QUINA -> if (dark) {
        BrandColors(Color(0xFFC4A5FF), Color(0xFF2A0A5E), Color(0xFF43217E), Color(0xFFE9DDFF))
    } else {
        BrandColors(Color(0xFF5E35B1), Color(0xFFFFFFFF), Color(0xFFE9DDFF), Color(0xFF2A0A5E))
    }
}

val AmberSecondary = Color(0xFF7A5900)
val AmberOnSecondary = Color(0xFFFFFFFF)
val AmberSecondaryContainer = Color(0xFFFFDF9E)
val AmberOnSecondaryContainer = Color(0xFF261A00)

val TealTertiary = Color(0xFF00696E)
val TealOnTertiary = Color(0xFFFFFFFF)
val TealTertiaryContainer = Color(0xFF9CF1F7)
val TealOnTertiaryContainer = Color(0xFF002022)

val ErrorRed = Color(0xFFBA1A1A)
val OnErrorRed = Color(0xFFFFFFFF)
val ErrorContainerRed = Color(0xFFFFDAD6)
val OnErrorContainerRed = Color(0xFF410002)

// Par escuro do Material 3: o vermelho do tema claro dava 2,86:1 sobre o fundo escuro.
val ErrorRedDark = Color(0xFFFFB4AB)
val OnErrorRedDark = Color(0xFF690005)
val ErrorContainerRedDark = Color(0xFF93000A)
val OnErrorContainerRedDark = Color(0xFFFFDAD6)

val AmberSecondaryDark = Color(0xFFF5BE48)
val AmberOnSecondaryDark = Color(0xFF402D00)
val AmberSecondaryContainerDark = Color(0xFF5C4300)
val AmberOnSecondaryContainerDark = Color(0xFFFFDF9E)

val TealTertiaryDark = Color(0xFF80D4DB)
val TealOnTertiaryDark = Color(0xFF00363A)
val TealTertiaryContainerDark = Color(0xFF004F53)
val TealOnTertiaryContainerDark = Color(0xFF9CF1F7)


// Fundos e contornos sem matiz, para a cor da loteria não se misturar com eles.
data class NeutralColors(
    val surface: Color,
    val surfaceContainerLowest: Color,
    val surfaceContainerLow: Color,
    val surfaceContainer: Color,
    val surfaceContainerHigh: Color,
    val surfaceContainerHighest: Color,
    val onSurface: Color,
    val surfaceVariant: Color,
    val onSurfaceVariant: Color,
    val outline: Color,
    val outlineVariant: Color,
)

val LightNeutrals = NeutralColors(
    surface = Color(0xFFF9F9F9),
    surfaceContainerLowest = Color(0xFFFFFFFF),
    surfaceContainerLow = Color(0xFFF4F4F4),
    surfaceContainer = Color(0xFFEFEFEF),
    surfaceContainerHigh = Color(0xFFE8E8E8),
    surfaceContainerHighest = Color(0xFFE2E2E2),
    onSurface = Color(0xFF1C1C1C),
    surfaceVariant = Color(0xFFE2E2E2),
    onSurfaceVariant = Color(0xFF474747),
    outline = Color(0xFF767676),
    outlineVariant = Color(0xFFC6C6C6),
)

val DarkNeutrals = NeutralColors(
    surface = Color(0xFF131313),
    surfaceContainerLowest = Color(0xFF0E0E0E),
    surfaceContainerLow = Color(0xFF1C1C1C),
    surfaceContainer = Color(0xFF202020),
    surfaceContainerHigh = Color(0xFF2A2A2A),
    surfaceContainerHighest = Color(0xFF353535),
    onSurface = Color(0xFFE2E2E2),
    surfaceVariant = Color(0xFF474747),
    onSurfaceVariant = Color(0xFFC6C6C6),
    outline = Color(0xFF919191),
    outlineVariant = Color(0xFF474747),
)
