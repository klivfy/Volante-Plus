import { Lottery } from '../../types/domain';
import { NULL_TEST_ALPHA } from '../nullTest';
import { PERIOD_ALPHA } from '../periodEvidence';

/**
 * Contrato de calibração — catálogo único dos métodos estatísticos que fazem
 * afirmação de significância.
 *
 * WHY: cada método que promete um nível de significância (α) precisa ser
 * medido contra o que realmente entrega, sob o modelo nulo que ele assume
 * (históricos honestos, iid uniforme). Este catálogo é a única fonte de
 * verdade: consumido pelo harness de calibração (`runner.ts`), pelo teste de
 * unidade e, na Fase 2/3 do plano de confiabilidade, pelo relatório de
 * auditoria e pelo gate de CI. Alterar α aqui exige pull request dedicado com
 * recalibração completa (docs/calibration-contract.md).
 *
 * Honestidade: os sorteios da Caixa são eventos aleatórios independentes.
 * Calibração não torna nenhum método capaz de prever resultados — garante que
 * "anomalia com α = 5%" significa exatamente isso.
 */

/** Método verificado por Monte Carlo em históricos honestos. */
export type CalibrationKind = 'monte-carlo' | 'exato';

export interface CalibrationEntry {
  /** Identificador estável (nome do módulo + espaço quando aplicável). */
  method: string;
  /** Afirmação estatística que o método faz ao usuário. */
  claim: string;
  /** α nominal declarado; `null` para métodos exatos (verificação direta). */
  alpha: number | null;
  kind: CalibrationKind;
  /** Onde a afirmação aparece para o usuário (ou "interno/auditoria"). */
  surface: string;
  /** Loteria usada como referência na medição (histórico honesto). */
  lottery: Lottery | null;
  /**
   * `true` quando o método entra no teste de unidade rápido (N pequeno,
   * tolerância larga — prova do mecanismo). O gate estrito (α + 2 p.p. com
   * N = 2.000) é da Fase 3 e cobre todos os métodos `monte-carlo`.
   */
  smoke: boolean;
  /**
   * Taxa mínima de sinalizações, conferida só a partir de `GATE_RUNS`: reprova
   * um teste que nunca acusa nada.
   */
  minRate?: number;
}

export const FPR_TOLERANCE_PTS = 2;
export const SMOKE_TOLERANCE_PTS = 5;
export const SMOKE_RUNS = 300;
export const SMOKE_HISTORY_LENGTH = 400;
/**
 * N de históricos do gate estrito do contrato (Fase 3, workflow semanal) e a
 * partir do qual o relatório de auditoria (Fase 2) aplica a tolerância
 * estrita de 2 p.p. — acima disso, a incerteza de Wilson já não justifica a
 * folga de 5 p.p. da fumaça.
 */
export const GATE_RUNS = 2000;
/** Semente base pública: qualquer pessoa reproduz os mesmos vereditos. */
export const SMOKE_SEED_BASE = 20261028;

export const CALIBRATION_CATALOG: readonly CalibrationEntry[] = [
  {
    method: 'numberEvidence (dezenas)',
    claim:
      'Desvio por dezena bilateral com Bonferroni sobre o universo; veredito DESVIO_SIGNIFICATIVO só com rejeição corrigida',
    alpha: 0.05,
    kind: 'monte-carlo',
    surface: 'Painel de evidência (/analise-avancada)',
    lottery: Lottery.MEGA_SENA,
    smoke: true,
  },
  {
    method: 'numberEvidence (trevos)',
    claim: 'Mesmo teste no espaço dos trevos da +Milionária (2 de 6)',
    alpha: 0.05,
    kind: 'monte-carlo',
    surface: 'Painel de evidência (trevos)',
    lottery: Lottery.MAIS_MILIONARIA,
    smoke: true,
  },
  {
    method: 'periodEvidence (dezenas)',
    claim: 'Pior de 36 trechos do histórico por χ², com Bonferroni pelos 36 trechos',
    alpha: PERIOD_ALPHA,
    kind: 'monte-carlo',
    surface: 'Painel de evidência (períodos)',
    lottery: Lottery.MEGA_SENA,
    smoke: true,
  },
  {
    method: 'periodEvidence (trevos)',
    claim: 'Mesmo teste no espaço dos trevos da +Milionária (2 de 6)',
    alpha: PERIOD_ALPHA,
    kind: 'monte-carlo',
    surface: 'Painel de evidência (períodos, trevos)',
    lottery: Lottery.MAIS_MILIONARIA,
    smoke: true,
  },
  {
    method: 'painel de evidência (dezenas)',
    claim: 'O painel acusa algo, por dezena isolada ou por período',
    alpha: 0.05,
    kind: 'monte-carlo',
    surface: 'Painel de evidência (conjunto)',
    lottery: Lottery.MEGA_SENA,
    smoke: true,
  },
  {
    method: 'painel de evidência (trevos)',
    claim: 'O painel de trevos acusa algo, por trevo isolado ou por período',
    alpha: 0.05,
    kind: 'monte-carlo',
    surface: 'Painel de evidência (conjunto, trevos)',
    lottery: Lottery.MAIS_MILIONARIA,
    smoke: true,
  },
  {
    method: 'collisionTest',
    claim: 'P(≥ repetições de combinação | honesto) por cauda superior de Poisson',
    alpha: 0.05,
    kind: 'monte-carlo',
    surface: 'Interno/auditoria (drawDependence)',
    lottery: Lottery.MEGA_SENA,
    smoke: true,
  },
  {
    method: 'frequencyFairnessTest',
    claim: 'Uniformidade das frequências por χ² de aderência',
    alpha: 0.05,
    kind: 'monte-carlo',
    surface: 'Interno/auditoria (fairnessTests)',
    lottery: Lottery.MEGA_SENA,
    smoke: true,
  },
  {
    method: 'chiSquareGlobal (numberEvidence)',
    claim: 'χ² global calibrado para sorteio sem reposição (fator (m−1)/m)',
    alpha: 0.05,
    kind: 'monte-carlo',
    surface: 'Painel de evidência (qui-quadrado global)',
    lottery: Lottery.MEGA_SENA,
    smoke: true,
  },
  {
    method: 'walkForwardMulti (stabilityAnalysis)',
    claim: 'Significância por corte com correção de Bonferroni pelo nº de cortes',
    alpha: 0.05,
    kind: 'monte-carlo',
    surface: 'Backtesting (análise de estabilidade)',
    lottery: Lottery.MEGA_SENA,
    smoke: false,
  },
  {
    method: 'nullTest (Mega-Sena)',
    claim: 'Pesos do histórico contra os mesmos pesos trocados de dezena ao acaso, valor p bicaudal',
    alpha: NULL_TEST_ALPHA,
    kind: 'monte-carlo',
    surface: 'Teste contra o acaso (programa do Windows)',
    lottery: Lottery.MEGA_SENA,
    smoke: false,
    minRate: 0.015,
  },
  {
    method: 'nullTest (Quina)',
    claim: 'Pesos do histórico contra os mesmos pesos trocados de dezena ao acaso, valor p bicaudal',
    alpha: NULL_TEST_ALPHA,
    kind: 'monte-carlo',
    surface: 'Teste contra o acaso (programa do Windows)',
    lottery: Lottery.QUINA,
    smoke: false,
    minRate: 0.015,
  },
  {
    method: 'hypergeometricChances',
    claim: 'Chances exatas por faixa (hipergeométrica, recomputação independente)',
    alpha: null,
    kind: 'exato',
    surface: 'Telas de chances e EV',
    lottery: null,
    smoke: false,
  },
  {
    method: 'closureDesigner',
    claim: 'Garantia C(v,k,t) verificada por varredura exaustiva (verifyClosure)',
    alpha: null,
    kind: 'exato',
    surface: 'Tela de fechamento',
    lottery: null,
    smoke: false,
  },
];

export const monteCarloEntries = (): CalibrationEntry[] =>
  CALIBRATION_CATALOG.filter((entry) => entry.kind === 'monte-carlo');

export const smokeEntries = (): CalibrationEntry[] =>
  monteCarloEntries().filter((entry) => entry.smoke);
