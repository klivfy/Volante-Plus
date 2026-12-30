/** Resultado único e direção, com quatro casas como no estudo publicado. */
export const fourPlaces = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 4,
  maximumFractionDigits: 4,
});

/** Chances de algum prêmio, que ficam abaixo de 1% na Mega-Sena. */
export const threePlacesPercent = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});

/** Concursos premiados esperados. Uma casa: "2,607" se confundiria com dois mil. */
export const onePlace = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
