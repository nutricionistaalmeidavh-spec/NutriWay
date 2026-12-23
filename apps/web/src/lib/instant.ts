/**
 * Registros do sistema são gravados em UTC; a agenda guarda o horário local digitado.
 * Converte só os primeiros para o relógio do aparelho, para uma avaliação das 22h não aparecer no dia seguinte.
 */
export function localInstant(value: string) {
  const utc = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(value)
    ? value
    : /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)
      ? value.replace(' ', 'T') + 'Z'
      : '';
  if (!utc) return value;
  const d = new Date(utc);
  if (Number.isNaN(+d)) return value;
  return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
