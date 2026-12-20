import { useCallback, useEffect, useState } from 'react';
import browser from 'webextension-polyfill';
import {
  DEFAULT_SIMULATIONS_PER_NUMBER,
  analyzeBacktest,
  analyzeTrevoBacktest,
} from '../../../../web/src/engine/backtestAnalyzer';
import { generateGames, maxDistinctGames } from '../../../../web/src/engine/gameGenerator';
import { corroborateExportedBatch } from '../../../../web/src/engine/exportCorroboration';
import { formatGameExport } from '../../../../web/src/engine/exportFraming';
import { hasTrevos } from '../../../../web/src/engine/prizeRules';
import { HISTORY_SEED_META, loadHistorySeed } from '../../../../web/src/data/history';
import { historyFreshnessNotices } from '../../../../web/src/engine/historyFreshness';
import {
  GameBatch,
  GeneratedGame,
  Lottery,
  MAX_GAMES,
  MIN_GAMES,
  NumberPerformance,
} from '../../../../web/src/types/domain';
import { getDraws, getPerformances, savePerformances } from '../../../src/storage';

type Status = 'loading' | 'ready' | 'generating' | 'error';

const LOTTERY_LABEL: Record<Lottery, string> = {
  [Lottery.MEGA_SENA]: 'Mega-Sena',
  [Lottery.MAIS_MILIONARIA]: '+Milionária',
  [Lottery.QUINA]: 'Quina',
};

const LOTTERY_OPTIONS = [Lottery.MEGA_SENA, Lottery.MAIS_MILIONARIA, Lottery.QUINA];

/** Extensão não roda suggestCoveredBatch: rodapé mínimo (sem alegação). */
function copyText(
  lottery: Lottery,
  game: GeneratedGame,
  games: readonly GeneratedGame[],
  requestedGames: number,
  deliveredGames: number,
): string {
  const confirmed = corroborateExportedBatch(lottery, games).corroborated;
  return formatGameExport(lottery, game, {
    mode: 'avulsos',
    history: 'disabled',
    requestedGames,
    deliveredGames,
    corroboration: confirmed ? 'confirmed' : 'failed',
  });
}

/**
 * Popup simplificado da extensão: sem card de "próximo concurso" (fetch de
 * rede extra num popup que já pode ser fechado a qualquer momento) nem tela de
 * backtesting — só o essencial, seleção de loteria e geração de jogos, lido
 * do que o service worker já sincronizou em `chrome.storage.local`.
 */
export default function PopupContent() {
  const [lottery, setLottery] = useState<Lottery>(Lottery.MEGA_SENA);
  const [status, setStatus] = useState<Status>('loading');
  const [performances, setPerformances] = useState<NumberPerformance[]>([]);
  const [trevoPerformances, setTrevoPerformances] = useState<NumberPerformance[]>([]);
  const [batchCount, setBatchCount] = useState(MIN_GAMES);
  const [batch, setBatch] = useState<GameBatch | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [historyHint, setHistoryHint] = useState<string | null>(null);

  // Avisa o service worker que o popup abriu — o usuário "viu" os sorteios
  // novos, então ele limpa o badge do ícone (ver extension/src/background.ts).
  useEffect(() => {
    void browser.runtime.sendMessage({ type: 'popup-opened' }).catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setBatch(null);

    async function load(): Promise<void> {
      try {
        // Histórico = seed real embutido (do concurso 1) + o que a sincronização
        // já trouxe; o sincronizado prevalece sobre o seed no mesmo concurso.
        const stored = await getDraws(lottery);
        const byContest = new Map((await loadHistorySeed(lottery)).map((d) => [d.contestNumber, d]));
        for (const draw of stored) byContest.set(draw.contestNumber, draw);
        const draws = [...byContest.values()].sort((a, b) => a.contestNumber - b.contestNumber);
        const last = draws.length ? draws[draws.length - 1] : null;
        const lastContest = last?.contestNumber ?? 0;
        const notices = historyFreshnessNotices({
          lottery,
          lastContest: last?.contestNumber ?? null,
          lastDate: last?.date ?? null,
          reachable: lastContest > HISTORY_SEED_META[lottery].lastContest ? true : null,
          manualCache: false,
          today: new Date().toLocaleDateString('en-CA'),
        });
        setHistoryHint(
          notices.some((notice) => notice.kind === 'seed-only' || notice.kind === 'stale')
            ? `Histórico até o concurso ${lastContest}${last?.date ? ` (${last.date})` : ''}. A extensão só consulta a fonte principal; se o seed não avançou, a sugestão usa o que está salvo.`
            : last
              ? `Histórico até o concurso ${last.contestNumber} (${last.date}).`
              : null,
        );

        // Cache defasado (chegou concurso novo desde a análise) é recalculado.
        const cached = await getPerformances(lottery);
        if (cancelled) return;
        if (cached && (cached.lastContest ?? 0) >= lastContest) {
          setPerformances(cached.performances);
          setTrevoPerformances(cached.trevoPerformances);
          setStatus('ready');
          return;
        }

        const computed = analyzeBacktest(draws, lottery, DEFAULT_SIMULATIONS_PER_NUMBER);
        const computedTrevos = analyzeTrevoBacktest(draws, lottery, DEFAULT_SIMULATIONS_PER_NUMBER);
        if (cancelled) return;

        setPerformances(computed);
        setTrevoPerformances(computedTrevos);
        void savePerformances(lottery, computed, computedTrevos, lastContest);
        setStatus('ready');
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Falha ao carregar dados.');
        setStatus('error');
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [lottery]);

  const handleGenerate = useCallback(() => {
    setStatus('generating');
    setError(null);
    // Adia pro próximo tick só pra "Gerando…" pintar antes do cálculo síncrono.
    setTimeout(() => {
      try {
        const result = generateGames(lottery, batchCount, performances, { trevoPerformances });
        setBatch(result);
        setStatus('ready');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Não foi possível gerar os jogos.');
        setStatus('error');
      }
    }, 0);
  }, [lottery, batchCount, performances, trevoPerformances]);

  async function handleCopy(index: number, text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex((current) => (current === index ? null : current)), 1500);
    } catch {
      // Sem permissão de clipboard no popup — silencioso, não é crítico.
    }
  }

  const busy = status === 'loading' || status === 'generating';

  return (
    <main>
      <h1>Volante+</h1>

      <div className="lottery-selector" role="group" aria-label="Escolha a loteria">
        {LOTTERY_OPTIONS.map((option) => (
          <button
            key={option}
            type="button"
            className={option === lottery ? 'chip chip--selected' : 'chip'}
            aria-pressed={option === lottery}
            disabled={busy}
            onClick={() => setLottery(option)}
          >
            {LOTTERY_LABEL[option]}
          </button>
        ))}
      </div>

      {historyHint && (
        <p className="hint" data-testid="extension-history-freshness">
          {historyHint}
        </p>
      )}

      {status === 'error' && error && <p className="error">{error}</p>}

      <div className="controls">
        <label htmlFor="game-count">Quantos jogos: {batchCount}</label>
        <input
          id="game-count"
          type="range"
          min={MIN_GAMES}
          max={MAX_GAMES}
          value={batchCount}
          disabled={busy}
          onChange={(event) => setBatchCount(Number(event.target.value))}
        />

        <button type="button" className="primary" onClick={handleGenerate} disabled={busy} aria-busy={busy}>
          {status === 'loading' ? 'Analisando histórico…' : status === 'generating' ? 'Gerando…' : 'Gerar jogos'}
        </button>
        {performances.length > 0 && batchCount > maxDistinctGames(lottery, new Set(performances.map((p) => p.number)).size) && (
          <p className="hint" data-testid="extension-batch-limited">
            Com {new Set(performances.map((p) => p.number)).size} dezenas, cabem até {maxDistinctGames(lottery, new Set(performances.map((p) => p.number)).size)} jogo(s) sem repetir dezenas.
          </p>
        )}
      </div>

      {batch && (
        <>
          <p className="hint" data-testid="extension-no-claim">
            Lote por cobertura; sem alegação preditiva. O texto copiado inclui este aviso.
          </p>
          {batch.games.length < batchCount && (
            <p className="hint" data-testid="extension-batch-truncated">
              Pedido de {batchCount} jogos; o lote saiu com {batch.games.length} porque as dezenas não se repetem entre jogos.
            </p>
          )}
          <ul className="games" aria-label="Jogos gerados">
          {batch.games.map((game, index) => (
            <li key={index} className="game-card">
              <div className="game-card__header">
                <span>Jogo {String(index + 1).padStart(2, '0')}</span>
                <button type="button" onClick={() => void handleCopy(index, copyText(lottery, game, batch.games, batchCount, batch.games.length))}>
                  {copiedIndex === index ? 'Copiado!' : 'Copiar'}
                </button>
              </div>
              <div className="game-card__numbers">
                {game.numbers.map((n) => (
                  <span key={n} className="ball">
                    {String(n).padStart(2, '0')}
                  </span>
                ))}
              </div>
              {hasTrevos(lottery) && game.trevoDuplas && game.trevoDuplas.length > 0 && (
                <div className="game-card__trevos">
                  {game.trevoDuplas.map((dupla, i) => (
                    <span key={i} className="trevo">
                      {dupla.join('-')}
                    </span>
                  ))}
                </div>
              )}
            </li>
          ))}
          </ul>
        </>
      )}
    </main>
  );
}
