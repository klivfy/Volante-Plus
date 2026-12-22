/**
 * Configuração central de privacidade (LGPD) — fonte única para a página
 * /privacidade, o banner de consentimento e o rodapé.
 *
 * `dpoEmail` é o canal do titular: precisa ser uma caixa monitorada.
 */

export const PRIVACY_CONFIG = {
  /** Nome público do controlador. */
  controllerName: 'Volante+',
  /**
   * Canal do Encarregado (DPO) para exercício dos direitos do Art. 18.
   */
  dpoEmail: 'privacidade@klivfy.com',
  /** Data (ISO) da última revisão desta política — exibida na página. */
  policyUpdatedAt: '2026-12-22',
} as const;
