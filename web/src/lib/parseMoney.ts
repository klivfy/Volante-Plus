/**
 * Valor em reais digitado pela pessoa: `804`, `804,00`, `1.234,50` ou `R$ 12`.
 * Ponto seguido de três dígitos separa milhar; nos demais casos vale como vírgula.
 *
 * @returns `null` quando o texto não é um valor válido, zero ou positivo.
 */
export function parseBrl(text: string): number | null {
  const clean = text.replace(/^\s*R\$/i, '').replace(/\s/g, '');
  const match = /^(\d+|\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/.exec(clean) ?? /^(\d+)\.(\d{1,2})$/.exec(clean);
  if (!match) return null;
  const value = Number(`${match[1].replace(/\./g, '')}.${match[2] ?? '0'}`);
  return Number.isSafeInteger(Math.round(value * 100)) ? value : null;
}
