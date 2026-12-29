import { useCallback, useEffect, useState } from 'react';
import browser from 'webextension-polyfill';
import { corroborateExportedBatch } from '../../../../web/src/engine/exportCorroboration';
import { formatGameExport } from '../../../../web/src/engine/exportFraming';
import { suggestCoveredBatch } from '../../../../web/src/engine/suggestionModel';
import { hasTrevos } from '../../../../web/src/engine/prizeRules';
import { loadHistorySeed } from '../../../../web/src/data/history';
import { historyFreshnessNotices, sourceConfirmation } from '../../../../web/src/engine/historyFreshness';
import { formatIsoDate } from '../../../../web/src/lib/formatDate';
import {
  Draw,
  GeneratedGame,
  Lottery,
  MAX_GAMES,
  MIN_GAMES,
} from '../../../../web/src/types/domain';
import { getDraws, getSyncStatus } from '../../../src/storage';

type Suggestion = ReturnType<typeof suggestCoveredBatch>;

type Status = 'loading' | 'ready' | 'generating' | 'error';

const LOTTERY_LABEL: Record<Lottery, string> = {
  [Lottery.MEGA_SENA]: 'Mega-Sena',
  [Lottery.MAIS_MILIONARIA]: '+Milionária',
  [Lottery.QUINA]: 'Quina',
};

const LOTTERY_OPTIONS = [Lottery.MEGA_SENA, Lottery.MAIS_MILIONARIA, Lottery.QUINA];

/** Mesmo rodapé da web: o texto declara os pesos que o gerador de fato usou. */
function copyText(
  lottery: Lottery,
  game: GeneratedGame,
  { batch, coverage }: Suggestion,
  requestedGames: number,
): string {
  const confirmed = corroborateExportedBatch(lottery, batch.games).corroborated;
  return formatGameExport(lottery, game, {
    mode: 'avulsos',
    favorableResults: confirmed ? coverage.favorableResults : undefined,
    totalResults: confirmed ? coverage.totalResults : undefined,
    history: coverage.historyEnabled ? 'enabled' : 'disabled',
    requestedGames,
    deliveredGames: batch.games.length,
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
  const [draws, setDraws] = useState<Draw[]>([]);
  const [batchCount, setBatchCount] = useState(MIN_GAMES);
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [copyNotice, setCopyNotice] = useState<{ text: string; failed: boolean } | null>(null);
  const [historyHint, setHistoryHint] = useState<string | null>(null);

  // Avisa o service worker que o popup abriu — o usuário "viu" os sorteios
  // novos, então ele limpa o badge do ícone (ver extension/src/background.ts).
  useEffect(() => {
    void browser.runtime.sendMessage({ type: 'popup-opened' }).catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setSuggestion(null);
    setCopyNotice(null);

    async function load(): Promise<void> {
      try {
        // Histórico = seed real embutido (do concurso 1) + o que a sincronização
        // já trouxe; o sincronizado prevalece sobre o seed no mesmo concurso.
        const stored = await getDraws(lottery);
        const byContest = new Map((await loadHistorySeed(lottery)).map((d) => [d.contestNumber, d]));
        for (const draw of stored) byContest.set(draw.contestNumber, draw);
        const history = [...byContest.values()].sort((a, b) => a.contestNumber - b.contestNumber);
        const last = history.length ? history[history.length - 1] : null;
        const sync = await getSyncStatus(lottery);
        if (cancelled) return;
        const notices = historyFreshnessNotices({
          lottery,
          lastContest: last?.contestNumber ?? null,
          lastDate: last?.date ?? null,
          confirmation: sourceConfirmation(last?.contestNumber ?? null, sync ?? null, Date.now()),
          manualCache: false,
          today: new Date().toLocaleDateString('en-CA'),
        });
        const range = last ? `Histórico até o concurso ${last.contestNumber} (${formatIsoDate(last.date)}).` : null;
        setHistoryHint(
          range && notices.length > 0
            ? `${range} Não foi possível confirmar se há concurso mais novo. Os jogos usam o que está salvo.`
            : range,
        );
        setDraws(history);
        setStatus('ready');
      } catch {
        if (cancelled) return;
        setError('Não foi possível ler o histórico salvo. Feche e abra a extensão para tentar de novo.');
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
    setCopyNotice(null);
    // Adia pro próximo tick só pra "Gerando…" pintar antes do cálculo síncrono.
    setTimeout(() => {
      try {
        setSuggestion(suggestCoveredBatch(lottery, batchCount, draws));
        setStatus('ready');
      } catch {
        setError('Não foi possível gerar os jogos. Tente novamente.');
        setStatus('error');
      }
    }, 0);
  }, [lottery, batchCount, draws]);

  async function handleCopy(index: number, text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      setCopyNotice({ text: `Jogo ${String(index + 1).padStart(2, '0')} copiado.`, failed: false });
      setTimeout(() => setCopiedIndex((current) => (current === index ? null : current)), 1500);
    } catch {
      setCopiedIndex(null);
      setCopyNotice({ text: 'Não foi possível copiar. Anote as dezenas do jogo ou tente de novo.', failed: true });
    }
  }

  const batch = suggestion?.batch ?? null;
  const busy = status === 'loading' || status === 'generating';

  return (
    <main data-lottery={lottery}>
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

      {status === 'error' && error && <p className="error" role="alert">{error}</p>}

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
          {status === 'loading' ? 'Carregando histórico…' : status === 'generating' ? 'Gerando…' : 'Gerar jogos'}
        </button>
      </div>

      {suggestion && batch && (
        <>
          <p className="hint" data-testid="extension-no-claim">
            Lote por cobertura; sem alegação preditiva. O texto copiado inclui este aviso.
          </p>
          {batch.games.length < batchCount && (
            <p className="hint" data-testid="extension-batch-truncated">
              Pedido de {batchCount} jogos; o lote saiu com {batch.games.length} porque as dezenas não se repetem entre jogos.
            </p>
          )}
          <p className={copyNotice?.failed ? 'error' : 'sr-only'} role="status">
            {copyNotice?.text}
          </p>
          <ul className="games" aria-label="Jogos gerados">
          {batch.games.map((game, index) => (
            <li key={index} className="game-card">
              <div className="game-card__header">
                <span>Jogo {String(index + 1).padStart(2, '0')}</span>
                <button type="button" onClick={() => void handleCopy(index, copyText(lottery, game, suggestion, batchCount))}>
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
