package com.volanteplus.loterias.domain.generator

import com.volanteplus.loterias.domain.model.Lottery
import kotlin.math.exp
import kotlin.math.ln

/**
 * Popularidade das dezenas entre os apostadores brasileiros, medida nos
 * ganhadores que a Caixa divulga em cada concurso.
 *
 * Porta de `measuredPopularity.ts`, com os mesmos pesos, conferidos pelos testes
 * dourados. Estudo e limites em `docs/estudos/popularidade-brasil/`. Não muda a
 * chance de acertar, só com quantas pessoas o prêmio seria dividido.
 *
 * A +Milionária não foi medida e continua na heurística de [Unpopularity].
 */
object MeasuredPopularity {

    /**
     * [numberWeights] é o peso em log de cada dezena, a partir da 1. Os expoentes
     * dizem quanto a soma pesa na faixa principal: o teórico supõe dezenas
     * escolhidas de forma independente, e o estimado vem de poucos ganhadores.
     * [lowBound] e [highBound] são a popularidade teórica do 1% de jogos menos e
     * mais disputados; fora daí o estudo quase não tem concursos.
     */
    class Model(
        val estimatedExponent: Double,
        val theoreticalExponent: Double,
        val lowBound: Double,
        val highBound: Double,
        val numberWeights: List<Double>,
    )

    private val megaSena = Model(
        estimatedExponent = 0.85,
        theoreticalExponent = 6.0 / 4.0,
        lowBound = 0.4586,
        highBound = 2.108,
        numberWeights = listOf(
            0.01203, 0.0841, 0.28022, 0.06634, 0.20487, 0.08631, 0.15328, 0.08436,
            0.10782, 0.10815, 0.0723, 0.10091, 0.18534, 0.00777, 0.02716, -0.0132,
            0.09926, 0.04538, 0.08297, 0.0516, -0.03442, -0.02358, 0.06457, 0.07166,
            0.05081, -0.06464, 0.05874, 0.00065, 0.10828, -0.12145, -0.11832, -0.06595,
            0.0579, -0.04045, -0.02486, -0.00275, -0.03527, -0.05006, -0.0828, -0.06488,
            -0.16849, -0.04921, -0.07949, 0.06124, -0.0429, -0.06777, -0.05248,
            -0.07382, -0.0855, -0.20612, -0.09559, -0.11621, -0.08165, -0.08489,
            -0.09139, -0.05927, -0.06663, 0.05314, -0.10887, -0.11427,
        ),
    )

    private val quina = Model(
        estimatedExponent = 0.96,
        theoreticalExponent = 5.0 / 3.0,
        lowBound = 0.4614,
        highBound = 2.0957,
        numberWeights = listOf(
            0.04329, 0.08906, 0.15319, 0.15156, 0.21578, 0.07433, 0.1413, 0.0993,
            0.13044, 0.15639, 0.09612, 0.11753, 0.22297, 0.06986, 0.0856, 0.03363,
            0.12024, 0.07964, 0.16849, -0.04352, -0.03868, 0.02384, 0.09737, 0.0924,
            0.07602, 0.00227, 0.08289, 0.04118, 0.02419, -0.11457, -0.0724, -0.03688,
            0.09582, 0.01321, 0.03843, 0.0267, 0.00903, -0.04453, -0.03678, -0.11638,
            -0.12247, -0.02384, 0.0133, 0.07745, 0.03396, -0.03233, 0.01893, 0.00065,
            -0.01845, -0.12074, -0.09857, -0.04819, 0.00827, 0.00873, 0.00729, 0.00932,
            0.00011, -0.03355, -0.07663, -0.13396, -0.16558, -0.11732, -0.08765,
            -0.08065, -0.07093, -0.08699, -0.09014, -0.10378, -0.07528, -0.16137,
            -0.09904, -0.07198, -0.08632, -0.09071, -0.07666, -0.11471, -0.01782,
            -0.10533, -0.0704, -0.06499,
        ),
    )

    fun modelOf(lottery: Lottery): Model? = when (lottery) {
        Lottery.MEGA_SENA -> megaSena
        Lottery.QUINA -> quina
        Lottery.MAIS_MILIONARIA -> null
    }

    /**
     * Popularidade do jogo frente à média de todos os jogos possíveis (1 = média),
     * dentro da faixa conferida, ou null na modalidade sem pesos medidos.
     */
    fun relativePopularity(lottery: Lottery, numbers: List<Int>, exponent: Double): Double? {
        val model = modelOf(lottery) ?: return null
        val theoretical = model.theoreticalExponent
        val theoreticalMean = mean(model, theoretical, numbers.size)
        val sum = weightSum(model, numbers).coerceIn(
            ln(model.lowBound * theoreticalMean) / theoretical,
            ln(model.highBound * theoreticalMean) / theoretical,
        )
        return exp(exponent * sum) / mean(model, exponent, numbers.size)
    }

    /** Ordem de preferência do gerador: menor é menos disputado. */
    fun score(lottery: Lottery, numbers: List<Int>): Double =
        modelOf(lottery)?.let { weightSum(it, numbers) } ?: Unpopularity.penalty(lottery, numbers)

    private fun weightSum(model: Model, numbers: List<Int>): Double =
        numbers.sumOf { model.numberWeights[it - 1] }

    /**
     * Média exata de `exp(expoente · soma)` entre todos os jogos de [size] dezenas.
     * Acumula a média, e não a soma, para não depender do número de combinações.
     */
    private fun mean(model: Model, exponent: Double, size: Int): Double {
        val means = DoubleArray(size + 1)
        means[0] = 1.0
        model.numberWeights.forEachIndexed { index, weight ->
            val total = index + 1.0
            for (k in minOf(size, index + 1) downTo 1) {
                val withNumber = k / total
                means[k] = (1 - withNumber) * means[k] + withNumber * exp(exponent * weight) * means[k - 1]
            }
        }
        return means[size]
    }
}
