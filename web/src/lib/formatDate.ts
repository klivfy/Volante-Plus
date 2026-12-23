/** Data ISO (`aaaa-mm-dd…`) no formato brasileiro, sem passar por fuso horário. */
export function formatIsoDate(iso: string): string {
  return iso.slice(0, 10).split('-').reverse().join('/');
}
