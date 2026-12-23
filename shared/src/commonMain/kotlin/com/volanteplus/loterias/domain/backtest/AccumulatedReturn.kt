package com.volanteplus.loterias.domain.backtest

import com.volanteplus.loterias.domain.model.ContestOutlook
import com.volanteplus.loterias.domain.model.Lottery
import kotlin.math.expm1
import kotlin.math.ln1p

/**
 * Retorno esperado de uma aposta simples **em um concurso específico**,
 * levando em conta o prêmio acumulado de concursos anteriores.
 *
 * ## Por que isto é matemática comprovada e não palpite
 * [PrizeTable.expectedReturn] mostra que, em regime estacionário, o retorno
 * esperado é fixado em norma e nenhuma escolha de dezenas o altera. Isso
 * continua verdadeiro. Mas o retorno de um concurso **particular** varia: quando
 * ninguém acerta a faixa principal, o dinheiro dela vai para o concurso
 * seguinte. Quem aposta no concurso seguinte disputa um bolo formado pela
 * arrecadação daquele concurso **mais** o acumulado — dinheiro que não saiu do
 * bolso de quem está apostando agora. O retorno esperado sobe. Foi exatamente
 * esta assimetria que Stefan Mandel explorou nos anos 1980-90 (só valia a pena
 * cobrir todas as combinações quando o acumulado superava o custo de cobri-las).
 *
 * ## O modelo
 * Seja N o número de apostas simples do concurso (arrecadação / preço), p₁ a
 * probabilidade de uma aposta acertar a faixa principal, A o acumulado e
 * F₁ a fração do prêmio bruto destinada à faixa principal. O bolo da faixa
 * principal é `N · preço · s · F₁ + A`, onde s é a fração da arrecadação que
 * vira prêmio. Ele é rateado entre os K acertadores, K ~ Binomial(N, p₁), e só
 * é pago se K ≥ 1. O valor esperado que **uma** aposta recebe desse bolo é
 *
 *     bolo · (1 − (1 − p₁)^N) / N
 *
 * Demonstração: condicional a minha aposta acertar (probabilidade p₁), divido
 * o bolo com K' ~ Binomial(N − 1, p₁) outros acertadores, e
 * E[1 / (1 + K')] = (1 − (1 − p₁)^N) / (N · p₁). Multiplicando por p₁ dá a
 * fórmula. Somando sobre as N apostas, o bolo é pago com probabilidade
 * 1 − (1 − p₁)^N — exatamente a probabilidade de haver ao menos um acertador,
 * o que confere.
 *
 * As faixas inferiores de rateio têm milhares de acertadores por concurso, de
 * modo que a probabilidade de o bolo delas ficar sem ninguém é desprezível:
 * são tratadas como sempre pagas. As faixas de valor fixo entram pelo produto
 * probabilidade × valor, como já faz [PrizeTable].
 *
 * ## Limitações declaradas
 * - N é estimado pela arrecadação do concurso **anterior**. Acumulado alto
 *   atrai mais apostas, então N real tende a ser maior e o bônus real, menor.
 *   O número exibido é, portanto, um teto otimista, não uma promessa.
 * - Na +Milionária os prêmios fixos são pagos antes da divisão percentual, e
 *   a estimativa já respeita essa ordem (ver [PrizeTable.shareablePoolPerBet]).
 * - A Mega da Virada tem conta própria: usa as apostas da Virada anterior e o
 *   prêmio anunciado, porque o concurso que a antecede tem cerca de 85 vezes
 *   menos apostas. Nos demais especiais, que a API não identifica antes do
 *   sorteio, N fica subestimado e o retorno, superestimado.
 * - Depois de um especial, a arrecadação dele não serve de base e não há
 *   estimativa. Ver [comparableCollection].
 * - O acumulado muda **quando** apostar, nunca **o que** apostar. Nenhuma
 *   escolha de dezenas altera este número.
 */
object AccumulatedReturn {

    /**
     * Valor esperado que uma aposta recebe de um bolo [pool] rateado entre
     * acertadores de probabilidade [probability] cada, havendo [tickets]
     * apostas no concurso (incluindo a própria). Ver derivação acima.
     */
    fun expectedShareOfPool(pool: Double, probability: Double, tickets: Double): Double {
        require(pool >= 0.0) { "Bolo negativo: $pool" }
        require(probability in 0.0..1.0) { "Probabilidade inválida: $probability" }
        require(tickets >= 1.0) { "Número de apostas inválido: $tickets" }
        if (pool == 0.0 || probability == 0.0) return 0.0
        return pool * probabilityOfAnyWinner(probability, tickets) / tickets
    }

    /**
     * 1 − (1 − p)^N, calculado de forma numericamente estável para p da ordem
     * de 10⁻⁸ e N da ordem de 10⁷ (onde (1 − p)^N perderia precisão).
     */
    fun probabilityOfAnyWinner(probability: Double, tickets: Double): Double =
        -expm1(tickets * ln1p(-probability))

    /** Custo de cobrir todas as combinações simples — o limiar clássico de Mandel. */
    fun fullCoverageCost(lottery: Lottery): Double =
        distinctSimpleBets(lottery).toDouble() * PrizeTable.betPrice(lottery)

    /** Quantidade de apostas simples distintas da loteria. */
    fun distinctSimpleBets(lottery: Lottery): Long {
        val numbers = binomial(lottery.numberRange.count(), lottery.numbersDrawn)
        val trevos = if (lottery.hasTrevos) {
            binomial(Lottery.TREVO_RANGE.count(), Lottery.TREVOS_REQUIRED)
        } else {
            1L
        }
        return numbers * trevos
    }

    /**
     * Estimativa para o próximo concurso descrito por [outlook], ou null quando
     * a API não informou a arrecadação (sem N não há rateio a calcular).
     */
    fun estimate(outlook: ContestOutlook): Estimate? {
        val lottery = outlook.lottery
        val base = PrizeTable.expectedReturn(lottery)
        val price = base.betPrice
        val virada = isMegaDaVirada(outlook)
        val collection = if (virada) VIRADA_REFERENCE_COLLECTION else comparableCollection(outlook)
        if (collection <= 0.0) return null
        val tickets = maxOf(1.0, collection / price)

        val topTier = base.tiers.first()
        val topFraction = (topTier.payout as? Payout.Share)?.fraction ?: 0.0
        val lowerShareFraction = base.tiers.drop(1).sumOf { tier ->
            (tier.payout as? Payout.Share)?.fraction ?: 0.0
        }

        // WHY (base compartilhada): as frações das faixas incidem sobre o bolo
        // de rateio, que na +Milionária é o bruto **menos** os prêmios fixos e
        // a reserva. Usar o bruto aqui reintroduziria, no número que a tela
        // mostra, a mesma violação de conservação que [PrizeTable] corrigiu.
        val shareablePerBet = PrizeTable.shareablePoolPerBet(lottery)
        val topPoolFromCollection = if (virada) {
            (outlook.estimatedTopPrize - outlook.accumulatedForNext).coerceAtLeast(0.0)
        } else {
            tickets * shareablePerBet * topFraction
        }
        val anyWinner = probabilityOfAnyWinner(topTier.probability, tickets)

        val topReturnWithoutAccumulated = topPoolFromCollection * anyWinner / tickets
        val accumulatedBonus =
            expectedShareOfPool(outlook.accumulatedForNext, topTier.probability, tickets)
        val lowerReturn = if (virada) {
            shareablePerBet * PrizeTable.VIRADA_LOWER_TIERS_NET_SHARE
        } else {
            shareablePerBet * lowerShareFraction + base.fixedTierReturn
        }

        val baseReturn = topReturnWithoutAccumulated + lowerReturn
        val breakEven = if (anyWinner > 0.0) {
            maxOf(0.0, (price - baseReturn) * tickets / anyWinner)
        } else {
            Double.POSITIVE_INFINITY
        }

        return Estimate(
            lottery = lottery,
            betPrice = price,
            tickets = tickets,
            topTierProbability = topTier.probability,
            probabilityOfAnyTopWinner = anyWinner,
            accumulated = outlook.accumulatedForNext,
            baseReturn = baseReturn,
            accumulatedBonus = accumulatedBonus,
            breakEvenAccumulated = breakEven,
            fullCoverageCost = fullCoverageCost(lottery),
            isMegaDaVirada = virada,
        )
    }

    /** Arrecadação do concurso 2.955, a Mega da Virada anterior, com aposta a R$ 6. */
    const val VIRADA_REFERENCE_COLLECTION = 3_052_431_720.0

    /** Abaixo disso, a data de 1º de janeiro não basta para chamar o concurso de Virada. */
    private const val VIRADA_MIN_PRIZE = 500_000_000.0

    fun isMegaDaVirada(outlook: ContestOutlook): Boolean =
        outlook.lottery == Lottery.MEGA_SENA &&
            outlook.nextDate?.dayOfYear == 1 &&
            outlook.estimatedTopPrize >= VIRADA_MIN_PRIZE

    /**
     * Arrecadação do último concurso, ou zero quando ele foi especial. Acima
     * destes valores, só houve concursos especiais desde 2017.
     */
    private fun comparableCollection(outlook: ContestOutlook): Double {
        val ordinaryLimit = when (outlook.lottery) {
            Lottery.MEGA_SENA -> 500_000_000.0
            Lottery.QUINA -> 80_000_000.0
            Lottery.MAIS_MILIONARIA -> Double.MAX_VALUE
        }
        return outlook.lastCollection.takeIf { it <= ordinaryLimit } ?: 0.0
    }

    /** Resultado do modelo para um concurso. Todos os valores em reais. */
    data class Estimate(
        val lottery: Lottery,
        val betPrice: Double,
        /** Apostas simples estimadas no concurso (arrecadação de base / preço). */
        val tickets: Double,
        val topTierProbability: Double,
        /** Probabilidade de a faixa principal ter ao menos um acertador. */
        val probabilityOfAnyTopWinner: Double,
        val accumulated: Double,
        /** Retorno esperado deste concurso se não houvesse acumulado. */
        val baseReturn: Double,
        /** Parcela do retorno esperado devida exclusivamente ao acumulado. */
        val accumulatedBonus: Double,
        /** Acumulado a partir do qual o retorno esperado igualaria o preço. */
        val breakEvenAccumulated: Double,
        /** Custo de cobrir todas as combinações (limiar de Mandel). */
        val fullCoverageCost: Double,
        /** true quando a base é a Virada anterior e o prêmio é o anunciado. */
        val isMegaDaVirada: Boolean = false,
    ) {
        /** Retorno esperado total deste concurso, por aposta simples. */
        val totalReturn: Double get() = baseReturn + accumulatedBonus

        /** Retorno esperado como fração do preço (0,30 = recebe 30 centavos por real). */
        val returnRatio: Double get() = totalReturn / betPrice

        /** Fração do custo de cobertura total que o acumulado já paga. */
        val coverageRatio: Double get() = accumulated / fullCoverageCost

        /** true no caso, historicamente raro, de retorno esperado ≥ preço. */
        val isFavorable: Boolean get() = totalReturn >= betPrice
    }

    private fun binomial(n: Int, k: Int): Long {
        require(k in 0..n)
        var result = 1L
        for (i in 1..k) {
            result = result * (n - k + i) / i
        }
        return result
    }
}
