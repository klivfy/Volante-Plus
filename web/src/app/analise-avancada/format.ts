export const percent = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
export const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });
export const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** Concursos mínimos para o benchmark e a simulação de banca. */
export const MIN_HISTORY = 40;
