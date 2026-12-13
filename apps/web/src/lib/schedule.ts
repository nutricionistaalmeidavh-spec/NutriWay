export type Period = 'day' | 'week' | 'month';
export function inPeriod(value: string, day: string, period: Period) {
  if (!day) return true;
  if (period === 'day') return value.startsWith(day);
  if (period === 'month') return value.startsWith(day.slice(0, 7));
  const date = new Date(day + 'T00:00:00Z');
  const monday = date.getTime() - ((date.getUTCDay() + 6) % 7) * 86400000;
  const time = Date.parse(value.slice(0, 10));
  return time >= monday && time < monday + 604800000;
}
