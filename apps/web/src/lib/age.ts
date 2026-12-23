/** Idade completa em uma data, a partir do nascimento do cadastro. Devolve null se faltar ou não fizer sentido. */
export function ageAt(birth: string | null | undefined, day: string) {
  const parse = (value: string) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    if (!match) return null;
    const [year, month, date] = match.slice(1).map(Number);
    const time = Date.UTC(year, month - 1, date);
    return new Date(time).getUTCDate() === date ? { year, month, date, time } : null;
  };
  const from = birth ? parse(birth) : null;
  const to = parse(day);
  if (!from || !to || to.time < from.time) return null;
  const months = (to.year - from.year) * 12 + to.month - from.month - (to.date < from.date ? 1 : 0);
  return { years: Math.floor(months / 12), months, days: Math.round((to.time - from.time) / 86400000) };
}
