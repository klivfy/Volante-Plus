/** Data ISO (`aaaa-mm-dd…`) no formato brasileiro, sem passar por fuso horário. */
export function formatIsoDate(iso: string): string {
  return iso.slice(0, 10).split('-').reverse().join('/');
}

const dateTimeFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'America/Sao_Paulo',
});

/** Instante ISO como `dd/mm, hh:mm`, no horário de Brasília. */
export function formatDateTime(iso: string): string {
  return dateTimeFormatter.format(new Date(iso));
}
