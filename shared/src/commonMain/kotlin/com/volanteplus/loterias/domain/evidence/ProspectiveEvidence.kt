package com.volanteplus.loterias.domain.evidence

import com.volanteplus.loterias.domain.model.Draw
import com.volanteplus.loterias.domain.model.Lottery
import java.time.LocalDate
import kotlin.math.exp
import kotlin.math.ln
import kotlin.math.max

/** Peso por rótulo, na posição `rótulo - 1`. */
data class DrawWeights(val numbers: List<Double>, val trevos: List<Double>)

/**
 * Critério registrado antes dos concursos que vai julgar. Espelha
 * `web/src/engine/evidence/preregistration.ts`.
 *
 * @property afterContest só contam concursos com número maior que este...
 * @property afterDate ...e, quando definido, sorteados depois desta data.
 * @property checkedThrough último concurso com dezenas conferidas na Caixa.
 */
data class FrozenEvidenceModel(
    val afterContest: Int,
    val afterDate: LocalDate?,
    val checkedThrough: Int,
    val weights: DrawWeights,
)

enum class EvidenceStatus { COUNTING, CONFIRMED, NOT_CONFIRMED, INTERRUPTED }

data class EvidenceState(
    val status: EvidenceStatus,
    val contests: Int,
    val lastContest: Int?,
    val evidence: Double,
    val maxEvidence: Double,
)

/**
 * Evidência acumulada dos pesos congelados, o mesmo cálculo de
 * `web/src/engine/evidence/prospectiveEvidence.ts`, conferido pelo teste
 * dourado.
 *
 * A evidência começa em 1 e, a cada concurso, é multiplicada pela razão entre
 * a probabilidade que os pesos deram ao resultado e a do sorteio uniforme.
 * Sob o acaso, a chance de alcançar [THRESHOLD] em algum momento é de no
 * máximo 1/60. A garantia depende de os pesos não mudarem durante a contagem.
 */
object ProspectiveEvidence {

    const val THRESHOLD = 60.0
    const val MAX_CONTESTS = 2000

    private val REGISTERED_ON: LocalDate = LocalDate.of(2026, 12, 22)

    fun modelOf(lottery: Lottery): FrozenEvidenceModel = when (lottery) {
        Lottery.MEGA_SENA -> FrozenEvidenceModel(3063, null, 3099, FrozenWeights.MEGA_SENA)
        Lottery.MAIS_MILIONARIA ->
            FrozenEvidenceModel(417, REGISTERED_ON, 417, FrozenWeights.MAIS_MILIONARIA)
        Lottery.QUINA -> FrozenEvidenceModel(7192, REGISTERED_ON, 7192, FrozenWeights.QUINA)
    }

    fun evaluate(
        lottery: Lottery,
        draws: List<Draw>,
        model: FrozenEvidenceModel = modelOf(lottery),
    ): EvidenceState {
        val weights = model.weights
        val normalization = logNormalization(weights.numbers, lottery.numbersDrawn) +
            if (lottery.hasTrevos) logNormalization(weights.trevos, Lottery.TREVOS_REQUIRED) else 0.0
        val threshold = ln(THRESHOLD)

        var contests = 0
        var lastContest: Int? = null
        var logEvidence = 0.0
        var maxLogEvidence = 0.0
        fun state(status: EvidenceStatus) =
            EvidenceState(status, contests, lastContest, exp(logEvidence), exp(maxLogEvidence))

        var expected = model.afterContest + 1
        val candidates = draws
            .filter { it.lottery == lottery && it.contestNumber > model.afterContest }
            .sortedBy { it.contestNumber }
        for (draw in candidates) {
            // Lacuna ou repetição: vale a contagem até o concurso anterior.
            // Dezenas inválidas não chegam aqui, porque [Draw] as recusa.
            if (draw.contestNumber != expected) return state(EvidenceStatus.INTERRUPTED)
            expected++
            // Sorteado até o dia do registro: ocupa a sequência, mas não conta.
            if (model.afterDate != null && !draw.date.isAfter(model.afterDate)) continue

            logEvidence += normalization +
                draw.numbers.sumOf { ln(weights.numbers[it - 1]) } +
                draw.trevos.sumOf { ln(weights.trevos[it - 1]) }
            maxLogEvidence = max(maxLogEvidence, logEvidence)
            contests++
            lastContest = draw.contestNumber
            if (logEvidence >= threshold) return state(EvidenceStatus.CONFIRMED)
            if (contests == MAX_CONTESTS) return state(EvidenceStatus.NOT_CONFIRMED)
        }
        return state(EvidenceStatus.COUNTING)
    }

    /**
     * Pesos que o gerador pode usar, ou null enquanto a trava estiver
     * desligada. Exige a evidência e a conferência oficial do que ela contou.
     */
    fun confirmedWeights(
        lottery: Lottery,
        draws: List<Draw>,
        model: FrozenEvidenceModel = modelOf(lottery),
    ): DrawWeights? {
        val state = evaluate(lottery, draws, model)
        val last = state.lastContest ?: return null
        return model.weights.takeIf {
            state.status == EvidenceStatus.CONFIRMED && last <= model.checkedThrough
        }
    }

    /** Log da razão entre a massa uniforme e a massa dos pesos, por concurso. */
    private fun logNormalization(weights: List<Double>, drawn: Int): Double =
        ln(subsetMass(List(weights.size) { 1.0 }, drawn) / subsetMass(weights, drawn))

    /** Soma, sobre todos os subconjuntos de [drawn] rótulos, do produto dos pesos. */
    private fun subsetMass(weights: List<Double>, drawn: Int): Double {
        val coefficients = DoubleArray(drawn + 1)
        coefficients[0] = 1.0
        for (weight in weights) {
            for (size in drawn downTo 1) {
                coefficients[size] += weight * coefficients[size - 1]
            }
        }
        return coefficients[drawn]
    }
}
