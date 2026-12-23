package com.volanteplus.loterias.domain.evidence

import com.volanteplus.loterias.domain.backtest.NumberPerformance
import com.volanteplus.loterias.domain.backtest.PerformanceTier
import com.volanteplus.loterias.domain.model.Draw
import com.volanteplus.loterias.domain.model.Lottery
import java.time.LocalDate
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class GenerationWeightsTest {

    private val lottery = Lottery.MEGA_SENA
    private val model = ProspectiveEvidence.modelOf(lottery)

    /** Desempenho desigual, como o BacktestAnalyzer devolve sobre histórico real. */
    private val measured = lottery.numberRange.map {
        NumberPerformance(it, lottery, hitCount = it, simulatedHitRate = 0.1, weight = it / 60.0, tier = PerformanceTier.TOP)
    }

    /** Concursos que repetem as seis dezenas de maior peso: evidência artificial. */
    private val favorable = model.weights.numbers.withIndex()
        .sortedByDescending { it.value }.take(6).map { it.index + 1 }
    private val draws = (1..60).map {
        Draw(lottery, model.afterContest + it, LocalDate.of(2027, 1, 1), favorable)
    }

    @Test
    fun withoutEvidenceEveryNumberHasTheSameWeight() {
        val result = GenerationWeights.of(lottery, draws.take(1), measured, emptyList())
        assertEquals(WeightSource.EQUAL, result.source)
        assertEquals(setOf(1.0), result.numbers.map { it.weight }.toSet())
        assertEquals(measured.map { it.hitCount }, result.numbers.map { it.hitCount })
    }

    @Test
    fun evidenceWithoutOfficialCheckKeepsTheGateOff() {
        assertEquals(EvidenceStatus.CONFIRMED, ProspectiveEvidence.evaluate(lottery, draws).status)
        val unchecked = model.copy(checkedThrough = model.afterContest)
        val result = GenerationWeights.of(lottery, draws, measured, emptyList(), unchecked)
        assertEquals(WeightSource.EQUAL, result.source)
    }

    @Test
    fun confirmedAndCheckedEvidenceUsesTheFrozenWeights() {
        val checked = model.copy(checkedThrough = draws.last().contestNumber)
        val result = GenerationWeights.of(lottery, draws, measured, emptyList(), checked)
        assertEquals(WeightSource.CONFIRMED_HISTORY, result.source)
        assertEquals(favorable.first(), result.numbers.maxBy { it.weight }.number)
        assertTrue(result.numbers.all { it.weight in 0.6..1.0 })
    }
}
