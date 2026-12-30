import { GENERATION_POPULARITY } from '../config/generation';
import { closureGamesCount } from '../engine/closureDesigner';
import { Lottery } from '../types/domain';

/**
 * Prévia do fechamento fora da thread da tela: a prévia projeta e confere o
 * desenho inteiro a cada dezena marcada.
 */
export interface ClosurePreviewRequest {
  requestId: number;
  lottery: Lottery;
  pool: number[];
  guarantee: number;
}

export interface ClosurePreviewResponse {
  requestId: number;
  /** `null` se o desenho falhou. */
  games: number | null;
}

self.onmessage = ({ data }: MessageEvent<ClosurePreviewRequest>) => {
  let games: number | null = null;
  try {
    games = closureGamesCount(data.lottery, data.pool, data.guarantee, GENERATION_POPULARITY);
  } catch {
    // A tela mostra que não foi possível calcular; gerar continua possível.
  }
  const response: ClosurePreviewResponse = { requestId: data.requestId, games };
  self.postMessage(response);
};
