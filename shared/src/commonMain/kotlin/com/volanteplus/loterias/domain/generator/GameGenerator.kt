package com.volanteplus.loterias.domain.generator

import com.volanteplus.loterias.domain.backtest.NumberPerformance
import com.volanteplus.loterias.domain.backtest.PerformanceTier
import com.volanteplus.loterias.domain.model.Draw
import com.volanteplus.loterias.domain.model.GameBatch
import com.volanteplus.loterias.domain.model.GeneratedGame
import com.volanteplus.loterias.domain.model.Lottery
import com.volanteplus.loterias.domain.model.TrevoStrategy
import java.security.SecureRandom
import java.util.Random
import kotlin.math.ceil

/**
 * Gerador de lotes de jogos simples ([Lottery.numbersDrawn] dezenas).
 *
 * Fonte única de dados: a lista de [NumberPerformance] produzida pelo
 * `BacktestAnalyzer`. Não existem mais estratégias selecionáveis — todo lote
 * é [GameBatch.STRATEGY_LABEL].
 *
 * O lote maximiza a chance de algum prêmio com dezenas disjuntas. A
 * deduplicação absoluta trata as dezenas elegíveis como um bolo que não se
 * repõe: o lote pode sair menor que [count] quando o universo (ou o pool)
 * não comporta N jogos — a mesma política de `gameGenerator.ts` (D1 da
 * spec 004). Na +Milionária econômica usa o arranjo ótimo de duplas de
 * trevo (docs/estudos/cobertura/estudo.md). Os pesos recebidos orientam a
 * escolha das dezenas e dos trevos dentro do arranjo, e a estimativa de
 * popularidade desempata as dezenas. Quem decide se eles podem vir do
 * histórico é a trava em `domain/evidence/GenerationWeights.kt`.
 *
 * WHY (tiers recalculados aqui): o tier gravado em cada [NumberPerformance]
 * é relativo ao universo inteiro da loteria. No modo Fechamento o universo
 * encolhe para as dezenas marcadas no volante, então as fatias 40/30/30
 * precisam ser recalculadas sobre o conjunto elegível — caso contrário um
 * fechamento só com dezenas "frias" ficaria sem tier TOP algum.
 *
 * WHY (dispatcher): [generate] é `suspend` mas não troca de contexto; quem
 * chama escolhe o despacho. Mantém o domínio livre de `Dispatchers` e os
 * testes determinísticos.
 *
 * O RNG padrão é [SecureRandom], semeado pelo sistema operacional (entropia
 * verdadeira); testes e relatórios reproduzíveis injetam um [Random] semeado.
 */
class GameGenerator(private val random: Random = SecureRandom()) {

    /**
     * @param count quantidade de jogos, em [MIN_GAMES]..[MAX_GAMES].
     * @param performances desempenho das dezenas; obrigatório e não vazio.
     * @param trevoPerformances desempenho dos trevos 1..6; vazio ou incompleto
     *   cai no fallback de pesos iguais.
     * @param pool modo Fechamento: restringe o sorteio às dezenas marcadas.
     * @param payoutCandidates candidatos avaliados por vaga no desempate por
     *   rateio. `1` usa o primeiro candidato válido sorteado pelos tiers.
     */
    suspend fun generate(
        lottery: Lottery,
        count: Int,
        performances: List<NumberPerformance>,
        trevoPerformances: List<NumberPerformance> = emptyList(),
        trevoStrategy: TrevoStrategy = TrevoStrategy.ECONOMICO,
        pool: Collection<Int>? = null,
        payoutCandidates: Int = PAYOUT_CANDIDATES,
    ): GameBatch {
        require(count in MIN_GAMES..MAX_GAMES) {
            "Quantidade de jogos deve estar em $MIN_GAMES..$MAX_GAMES"
        }
        require(payoutCandidates >= 1) { "payoutCandidates deve ser >= 1" }
        require(performances.isNotEmpty()) {
            "Geração exige o desempenho das dezenas (lista vazia)"
        }

        val source = pool?.toList()
        if (source != null) {
            require(source.toSet().size == source.size) { "Dezenas repetidas no fechamento" }
            require(source.all { it in lottery.numberRange }) {
                "Dezena do fechamento fora do intervalo ${lottery.numberRange}"
            }
        }

        val eligible = performances
            .filter { it.number in lottery.numberRange }
            .filter { source == null || it.number in source }
            .distinctBy { it.number }
        require(eligible.size >= lottery.numbersDrawn) {
            "Desempenho insuficiente para formar um jogo (dezenas elegíveis: ${eligible.size})"
        }

        val numberTiers = tiersOf(eligible)
        val target = minOf(count, maxDistinctGames(eligible.size, lottery.numbersDrawn))
        val usedNumbers = mutableSetOf<Int>()
        val games = mutableListOf<GeneratedGame>()
        while (games.size < target) {
            val availableTiers =
                numberTiers.map { tier -> tier.filterNot { it.number in usedNumbers } }
            val remaining = eligible.map { it.number }.filter { it !in usedNumbers }.sorted()
            val game = nextDistinctGame(games, availableTiers, lottery, payoutCandidates)
                ?: remaining.takeIf { it.size >= lottery.numbersDrawn }?.let { leftover ->
                    firstUnusedGame(leftover, lottery.numbersDrawn, games)
                }
                ?: break
            games += game
            usedNumbers.addAll(game.numbers)
        }

        val duplas = trevoDuplasByGame(lottery, games.size, trevoStrategy, trevoPerformances)
        return GameBatch(
            lottery = lottery,
            games = games.mapIndexed { index, game -> game.copy(trevoDuplas = duplas[index]) },
            performancesSnapshot = eligible,
            sourcePool = source?.sorted(),
        )
    }

    /**
     * Sorteia [PAYOUT_CANDIDATES] jogos e devolve o menos popular entre os
     * que ainda não estão no lote.
     *
     * A probabilidade de ganhar é idêntica para todos os candidatos — é o
     * teorema da invariância —, então este desempate não a altera. O que ele
     * altera é com quanta gente o prêmio seria dividido.
     */
    private fun leastPopularCandidate(
        existing: List<GeneratedGame>,
        numberTiers: List<List<NumberPerformance>>,
        lottery: Lottery,
        candidates: Int,
    ): GeneratedGame {
        var best: GeneratedGame? = null
        var bestPenalty = Double.MAX_VALUE
        repeat(candidates) {
            val candidate = buildGame(numberTiers, lottery)
            if (existing.any { it.numbers == candidate.numbers }) return@repeat
            val penalty = MeasuredPopularity.score(lottery, candidate.numbers)
            if (penalty < bestPenalty) {
                bestPenalty = penalty
                best = candidate
            }
        }
        return best ?: buildGame(numberTiers, lottery)
    }

    /** Minimização de repetição: resorteia enquanto o jogo já existir no lote. */
    private fun nextDistinctGame(
        existing: List<GeneratedGame>,
        numberTiers: List<List<NumberPerformance>>,
        lottery: Lottery,
        payoutCandidates: Int,
    ): GeneratedGame? {
        var candidate =
            leastPopularCandidate(existing, numberTiers, lottery, payoutCandidates)
        var attempts = 1
        while (attempts < MAX_DEDUP_ATTEMPTS && existing.any { it.numbers == candidate.numbers }) {
            candidate =
                leastPopularCandidate(existing, numberTiers, lottery, payoutCandidates)
            attempts++
        }
        return candidate.takeUnless { game -> existing.any { it.numbers == game.numbers } }
    }

    /** Se o sorteio repetir, percorre combinações até achar a primeira livre. */
    private fun firstUnusedGame(
        eligible: List<Int>,
        size: Int,
        existing: List<GeneratedGame>,
    ): GeneratedGame? {
        val indices = IntArray(size) { it }
        while (true) {
            val numbers = indices.map { eligible[it] }
            if (existing.none { it.numbers == numbers }) return GeneratedGame(numbers = numbers)

            var pivot = size - 1
            while (pivot >= 0 && indices[pivot] == eligible.size - size + pivot) pivot--
            if (pivot < 0) return null
            indices[pivot]++
            for (i in pivot + 1 until size) indices[i] = indices[i - 1] + 1
        }
    }

    private fun buildGame(
        numberTiers: List<List<NumberPerformance>>,
        lottery: Lottery,
    ): GeneratedGame {
        val picked = LinkedHashSet<Int>(lottery.numbersDrawn)
        while (picked.size < lottery.numbersDrawn) {
            picked += pickFromTiers(numberTiers, picked) ?: break
        }
        return GeneratedGame(
            // validação: dezenas sempre em ordem crescente e sem repetição
            numbers = picked.sorted(),
        )
    }

    /**
     * Sorteia o tier pela proporção-alvo e depois a dezena, ponderada pelo
     * peso. Se o tier sorteado já se esgotou, percorre os demais em ordem
     * circular — nunca devolve um jogo incompleto enquanto houver dezena.
     */
    private fun pickFromTiers(tiers: List<List<NumberPerformance>>, taken: Set<Int>): Int? {
        val roll = random.nextDouble()
        val start = when {
            roll < TOP_TIER_SHARE -> TOP_TIER_INDEX
            roll < TOP_TIER_SHARE + MID_TIER_SHARE -> MID_TIER_INDEX
            else -> LOW_TIER_INDEX
        }
        for (offset in tiers.indices) {
            val candidates = tiers[(start + offset) % tiers.size].filter { it.number !in taken }
            if (candidates.isNotEmpty()) return weightedPick(candidates)
        }
        return null
    }

    /** Roleta proporcional ao peso; pesos todos nulos degeneram em uniforme. */
    private fun weightedPick(candidates: List<NumberPerformance>): Int {
        val total = candidates.sumOf { it.weight }
        if (total <= 0.0) return candidates[random.nextInt(candidates.size)].number
        var threshold = random.nextDouble() * total
        for (candidate in candidates) {
            threshold -= candidate.weight
            if (threshold <= 0.0) return candidate.number
        }
        return candidates.last().number
    }

    /**
     * Fatia o ranking em TOP/MID/LOW pelos percentis 40/30/30.
     *
     * WHY (empate total vira tier único): quando todas as dezenas têm o mesmo
     * peso — o caso documentado de histórico vazio, em que o analisador
     * declara devolver "sorteio puro" — o ranking é decidido inteiramente
     * pelo desempate por número. Fatiar esse ranking criava três tiers
     * arbitrários (1..24, 25..42, 43..60) e o sorteio de tier dava 70% das
     * vagas às 24 primeiras dezenas: um viés forte, inventado a partir de
     * zero informação, e ainda por cima concentrado na faixa de aniversário,
     * a mais disputada de todas. Sem informação que ordene as dezenas, o
     * único sorteio defensável é o uniforme, e é o que um tier único produz.
     */
    private fun tiersOf(performances: List<NumberPerformance>): List<List<NumberPerformance>> {
        val weights = performances.map { it.weight }
        val spread = (weights.maxOrNull() ?: 0.0) - (weights.minOrNull() ?: 0.0)
        if (spread <= UNINFORMATIVE_WEIGHT_SPREAD) return listOf(performances.toList())

        val ranked = performances.sortedWith(
            compareByDescending<NumberPerformance> { it.weight }.thenBy { it.number }
        )
        val topCut = ceil(ranked.size * TOP_TIER_PERCENTILE).toInt().coerceIn(0, ranked.size)
        val midCut = (topCut + ceil(ranked.size * MID_TIER_PERCENTILE).toInt())
            .coerceIn(topCut, ranked.size)
        return listOf(
            ranked.subList(0, topCut),
            ranked.subList(topCut, midCut),
            ranked.subList(midCut, ranked.size),
        )
    }

    /**
     * Tiers dos trevos 1..6. WHY: quando o backtest não produziu desempenho
     * de trevos (ou produziu incompleto), o fallback é peso igual para todos
     * — melhor um sorteio uniforme honesto que um ranking sobre dados parciais.
     */
    private fun trevoTiers(
        lottery: Lottery,
        trevoPerformances: List<NumberPerformance>,
    ): List<List<NumberPerformance>> {
        val covered = trevoPerformances
            .filter { it.number in Lottery.TREVO_RANGE }
            .distinctBy { it.number }
        val complete = covered.map { it.number }.toSet() == Lottery.TREVO_RANGE.toSet()
        val source = if (complete) {
            covered
        } else {
            Lottery.TREVO_RANGE.map { trevo ->
                NumberPerformance(
                    number = trevo,
                    lottery = lottery,
                    hitCount = 0,
                    simulatedHitRate = 0.0,
                    weight = 1.0,
                    tier = PerformanceTier.MID,
                )
            }
        }
        return tiersOf(source)
    }

    private fun trevoDuplasByGame(
        lottery: Lottery,
        count: Int,
        strategy: TrevoStrategy,
        performances: List<NumberPerformance>,
    ): List<List<Set<Int>>> {
        if (!lottery.hasTrevos) return List(count) { emptyList() }
        if (strategy == TrevoStrategy.COBERTURA_TOTAL) return List(count) { allTrevoPairs }

        val tiers = trevoTiers(lottery, performances)
        val picked = mutableSetOf<Int>()
        val trevos = List(Lottery.TREVO_RANGE.count()) {
            checkNotNull(pickFromTiers(tiers, picked)).also { picked.add(it) }
        }
        return optimalTrevoPositions[count].map { (first, second) ->
            listOf(setOf(trevos[first], trevos[second]))
        }
    }

    companion object {
        /** Dezenas da Mega-Sena e da +Milionária; use [Lottery.numbersDrawn] no código novo. */
        const val GAME_SIZE = Draw.NUMBERS_DRAWN

        const val MIN_GAMES = 2
        const val MAX_GAMES = 8

        /** Proporção-alvo de vagas por tier (o LOW fica com o restante, 10%). */
        const val TOP_TIER_SHARE = 0.70
        const val MID_TIER_SHARE = 0.20

        /** Percentis que definem o tamanho de cada tier. */
        const val TOP_TIER_PERCENTILE = 0.40
        const val MID_TIER_PERCENTILE = 0.30

        /** Resorteios antes de procurar uma combinação livre de forma determinística. */
        const val MAX_DEDUP_ATTEMPTS = 10

        /**
         * Candidatos sorteados por vaga, dos quais fica o menos popular.
         *
         * WHY deste número (medido, não arbitrado): 4.000 lotes por
         * configuração, Mega-Sena, 20 milhões de apostas no concurso.
         *
         * | candidatos | ganho médio | dezenas ≤ 31 | combinações repetidas |
         * |-----------:|------------:|-------------:|----------------------:|
         * | 1          | −1,00%      | 52,5%        | 0 em 4.000            |
         * | 4          | +5,42%      | 33,5%        | 0 em 4.000            |
         * | 12         | **+7,84%**  | 22,6%        | **0 em 4.000**        |
         * | 24         | +8,84%      | 17,1%        | 2 em 4.000            |
         * | 50         | +9,63%      | 12,3%        | 2 em 4.000            |
         *
         * 12 captura 81% do ganho disponível sem nenhuma repetição medida.
         * Acima disso o retorno é decrescente e a concentração começa a
         * aparecer — e concentrar os lotes de todos os usuários nas mesmas
         * combinações "ótimas" recriaria a aglomeração que a otimização
         * existe para evitar, desta vez causada pelo próprio app.
         */
        const val PAYOUT_CANDIDATES = 12

        /**
         * Abaixo desta diferença entre o maior e o menor peso, o ranking não
         * carrega informação e a divisão em tiers seria arbitrária.
         */
        const val UNINFORMATIVE_WEIGHT_SPREAD = 1e-9

        /**
         * Quantos jogos cabem num lote sem repetir nenhuma dezena.
         * Espelha `maxDistinctGames` em `gameGenerator.ts`.
         */
        fun maxDistinctGames(eligibleCount: Int, numbersDrawn: Int): Int =
            if (numbersDrawn <= 0) 0 else eligibleCount / numbersDrawn

        private const val TOP_TIER_INDEX = 0
        private const val MID_TIER_INDEX = 1
        private const val LOW_TIER_INDEX = 2

        // Mesmo arranjo ótimo de trevoCoverage.ts, indexado pelo total de jogos.
        private val optimalTrevoPositions = listOf(
            emptyList(),
            listOf(0 to 1),
            listOf(0 to 1, 2 to 3),
            listOf(0 to 1, 2 to 3, 4 to 5),
            listOf(0 to 1, 0 to 2, 3 to 4, 3 to 5),
            listOf(0 to 1, 0 to 2, 1 to 2, 3 to 4, 3 to 5),
            listOf(1 to 3, 1 to 2, 2 to 3, 4 to 5, 0 to 5, 0 to 4),
            listOf(0 to 3, 0 to 2, 0 to 5, 3 to 4, 2 to 4, 1 to 5, 1 to 4),
            listOf(0 to 3, 0 to 2, 0 to 4, 2 to 3, 3 to 5, 1 to 2, 4 to 5, 1 to 4),
        )

        /** As C(6,2) = 15 duplas possíveis de trevos (Cobertura total). */
        val allTrevoPairs: List<Set<Int>> = buildList {
            val trevos = Lottery.TREVO_RANGE.toList()
            for (i in trevos.indices) {
                for (j in i + 1 until trevos.size) {
                    add(setOf(trevos[i], trevos[j]))
                }
            }
        }
    }
}
