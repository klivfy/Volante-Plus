const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** Valor em reais, como `R$ 1.234,50`. */
export function formatBrl(value: number): string {
  return reais.format(value);
}
