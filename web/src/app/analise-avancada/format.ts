export const percent = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
export const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });
export const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** Concursos mínimos para o benchmark e a simulação de banca. */
export const MIN_HISTORY = 40;

export const integer = new Intl.NumberFormat('pt-BR');
/** Acertos por jogo: as diferenças do teste contra o acaso aparecem na terceira ou quarta casa. */
export const meanHits = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 4,
  maximumFractionDigits: 4,
});

const twoSignificant = new Intl.NumberFormat('pt-BR', {
  minimumSignificantDigits: 2,
  maximumSignificantDigits: 2,
});
const upToTwoSignificant = new Intl.NumberFormat('pt-BR', { maximumSignificantDigits: 2 });

/** Valor p (ou limite da sua margem) com duas casas significativas. */
export function formatPValue(value: number): string {
  return twoSignificant.format(value);
}

/**
 * O menor valor p que `replicates` repetições permitem, 1 / (R + 1), já
 * formatado. `null` quando o valor está acima dele.
 */
export function smallestPValue(value: number, replicates: number): string | null {
  return Math.round(value * (replicates + 1)) <= 1 ? upToTwoSignificant.format(value) : null;
}
