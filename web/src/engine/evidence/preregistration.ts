import { Lottery } from '../../types/domain';
import { DrawWeights } from '../batchOdds';
import frozen from './frozenWeights.json';

/**
 * Critério da trava que decidirá se o gerador pode usar pesos históricos.
 *
 * Registrado em 22/12/2026, antes dos concursos que vai julgar na Quina e na
 * +Milionária. Na Mega-Sena repete o protocolo de confirmação já publicado em
 * `docs/estudos/previsibilidade-v2/protocolo-confirmacao.md`.
 *
 * Este módulo só registra o critério. O cálculo está em
 * `prospectiveEvidence.ts`, e o texto completo, em `docs/estudos/previsibilidade-v2/protocolo-trava.md`.
 *
 * Nenhum valor daqui, nem os pesos do JSON, muda depois de ver resultados.
 * Qualquer mudança vira versão nova, com contagem reiniciada em concursos
 * ainda não sorteados.
 */
export const EVIDENCE_PROTOCOL_VERSION = '1.0.0';

/** Dia do registro (America/Sao_Paulo). Só contam sorteios com data posterior. */
export const EVIDENCE_REGISTERED_ON = '2026-12-22';

/** Evidência que confirma a hipótese. Sob o acaso, a chance de alcançá-la é de no máximo 1/60. */
export const EVIDENCE_THRESHOLD = 60;

/** Concursos contados por modalidade. Sem alcançar o limite até aqui, a hipótese fica não confirmada. */
export const EVIDENCE_MAX_CONTESTS = 2000;

export interface FrozenEvidenceModel {
  /** Concursos usados no ajuste dos pesos, inclusive nas duas pontas. */
  readonly training: { readonly firstContest: number; readonly lastContest: number };
  /** SHA-256 do histórico embutido do concurso 1 até `training.lastContest`. */
  readonly historySha256: string;
  /** Só contam concursos com número maior que este... */
  readonly afterContest: number;
  /** ...e, quando definido, com data de sorteio posterior a esta. */
  readonly afterDate: string | null;
  /** Peso por rótulo, na posição `rótulo - 1`. */
  readonly weights: DrawWeights;
}

export const FROZEN_EVIDENCE_MODELS: Readonly<Record<Lottery, FrozenEvidenceModel>> = {
  [Lottery.MEGA_SENA]: {
    training: { firstContest: 1532, lastContest: 3063 },
    historySha256: 'c8ba05bd22ce09028caa2f797b58eacbb07dc53961ad9b42374b444ce6d930ee',
    afterContest: 3063,
    afterDate: null,
    weights: frozen.megasena,
  },
  [Lottery.MAIS_MILIONARIA]: {
    training: { firstContest: 1, lastContest: 417 },
    historySha256: '03149616518f01c7ebea3c179b2723559565bd0acf9cbeabbb02798aa90bd94b',
    afterContest: 417,
    afterDate: EVIDENCE_REGISTERED_ON,
    weights: frozen.maismilionaria,
  },
  [Lottery.QUINA]: {
    training: { firstContest: 1, lastContest: 7192 },
    historySha256: '573e642526b6ddb6ab178d5f2d4f83b4bda82cd723aac09376de30e53d0457ba',
    afterContest: 7192,
    afterDate: EVIDENCE_REGISTERED_ON,
    weights: frozen.quina,
  },
};
