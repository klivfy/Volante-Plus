package com.volanteplus.loterias.domain.evidence

import com.volanteplus.loterias.domain.backtest.NumberPerformance
import com.volanteplus.loterias.domain.backtest.PerformanceTier
import com.volanteplus.loterias.domain.model.Draw
import com.volanteplus.loterias.domain.model.Lottery

/** De onde vêm os pesos do próximo lote, com o texto que as telas mostram. */
enum class WeightSource(val title: String, val description: String) {
    EQUAL(
        "Pesos iguais",
        "Todas as dezenas têm o mesmo peso. O histórico só entra na escolha se a " +
            "evidência for confirmada em concursos novos.",
    ),
    CONFIRMED_HISTORY(
        "Pesos históricos",
        "A evidência foi confirmada em concursos novos, e os pesos registrados " +
            "orientam a escolha das dezenas.",
    ),
    MANUAL_BACKTEST(
        "Dados do seu backtest",
        "Você escolheu usar os dados do último backtest. Não há evidência de que " +
            "eles aumentem a chance de acerto.",
    ),
}

/** Dezenas e trevos com os pesos que a trava permite usar. */
data class GenerationWeights(
    val source: WeightSource,
    val numbers: List<NumberPerformance>,
    val trevos: List<NumberPerformance>,
) {
    companion object {
        /**
         * Troca os pesos medidos no histórico pelos que a trava permite: iguais
         * enquanto não houver confirmação, congelados depois dela. As contagens
         * medidas continuam disponíveis.
         */
        fun of(
            lottery: Lottery,
            draws: List<Draw>,
            numbers: List<NumberPerformance>,
            trevos: List<NumberPerformance>,
            model: FrozenEvidenceModel = ProspectiveEvidence.modelOf(lottery),
        ): GenerationWeights {
            val confirmed = ProspectiveEvidence.confirmedWeights(lottery, draws, model)
            return GenerationWeights(
                source = if (confirmed == null) WeightSource.EQUAL else WeightSource.CONFIRMED_HISTORY,
                numbers = numbers.withWeights(confirmed?.numbers),
                trevos = trevos.withWeights(confirmed?.trevos),
            )
        }

        // O tier fica neutro porque o GameGenerator o recalcula pelos pesos.
        private fun List<NumberPerformance>.withWeights(weights: List<Double>?) = map {
            it.copy(
                weight = if (weights == null) 1.0 else weights[it.number - 1] / weights.max(),
                tier = PerformanceTier.MID,
            )
        }
    }
}
