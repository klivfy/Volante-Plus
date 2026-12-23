/**
 * Configuração central de privacidade (LGPD) — fonte única para a página
 * /privacidade, o banner de consentimento e o rodapé.
 *
 * `dpoEmail` é o canal do titular: precisa ser uma caixa monitorada.
 */

export const PRIVACY_CONFIG = {
  /** Nome público do produto. */
  productName: 'Volante+',
  /** Empresa desenvolvedora, mantenedora e controladora (LGPD, Art. 9º). */
  company: {
    legalName: 'Klivfy Tecnologia e Consultoria em TI LTDA',
    cnpj: '68.027.889/0001-34',
    address: 'Rua Pais Leme, 215, Conj 1713, Pinheiros, São Paulo/SP, CEP 05424-150',
  },
  /**
   * Canal do Encarregado (DPO) para exercício dos direitos do Art. 18.
   */
  dpoEmail: 'privacidade@klivfy.com',
  /** Data (ISO) da última revisão desta política — exibida na página. */
  policyUpdatedAt: '2026-12-22',
  /** Idem, para o texto do programa de Windows. */
  desktopPolicyUpdatedAt: '2026-12-23',
} as const;
