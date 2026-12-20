package com.volanteplus.loterias.domain.generator

import com.volanteplus.loterias.domain.model.Lottery

/**
 * Mensagens de recusa do fechamento com garantia fora da web (spec 004 US4 / D2).
 *
 * Android e desktop recusam Quina (jogos de 5 dezenas) e +Milionária (trevos)
 * com o mesmo motivo. Onde a garantia é prometida, o desdobramento vem do
 * [ClosureDesigner] e passa por [ClosureDesigner.verify].
 */
object ClosureRefusal {
    fun forLottery(lottery: Lottery): String? = when {
        lottery.hasTrevos ->
            "Fechamento com garantia só vale para a Mega-Sena. Na " +
                "${lottery.displayName} as faixas também dependem dos trevos, e " +
                "acertar dezenas não garante prêmio."
        lottery.numbersDrawn != 6 ->
            "Fechamento com garantia ainda não está disponível para a " +
                "${lottery.displayName} neste app. Use os jogos avulsos."
        else -> null
    }

    fun missingDesign(guarantee: ClosureGuarantee, poolSize: Int): String =
        "Não há fechamento com garantia de ${guarantee.label} para $poolSize dezenas. " +
            "Marque de ${ClosureDesigner.SUPPORTED_POOL_SIZES.first} a " +
            "${ClosureDesigner.SUPPORTED_POOL_SIZES.last} dezenas."

    fun needMore(minSelection: Int, marked: Int): String =
        "Fechamento: marque ao menos $minSelection dezenas no volante (marcadas: $marked)."
}
