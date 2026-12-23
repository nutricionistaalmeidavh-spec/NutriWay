/** Tons suaves da identidade. A cor tem função: diz a área de destino, o momento da refeição ou o tipo de registro. */
export const tones = {
  green: 'nw-mint',
  blue: 'nw-info',
  lilac: 'nw-lilac',
  amber: 'nw-warning',
  berry: 'nw-berry',
  aqua: 'nw-aqua',
  neutral: 'bg-muted text-muted-foreground',
} as const;
export type Tone = keyof typeof tones;

const people: Tone[] = ['blue', 'amber', 'berry', 'green', 'lilac', 'aqua'];
/** A mesma pessoa tem sempre a mesma cor, em qualquer lista. */
export function personTone(name = ''): Tone {
  let sum = 0;
  for (const char of name) sum = (sum * 31 + char.charCodeAt(0)) >>> 0;
  return people[sum % people.length];
}

export const macroTone: Record<string, Tone> = {
  kcal: 'green',
  protein: 'berry',
  carb: 'amber',
  fat: 'blue',
  fiber: 'aqua',
};

export type MealMoment = 'breakfast' | 'snack' | 'lunch' | 'afternoon' | 'dinner' | 'unknown';
/** Momento da refeição pelo horário; sem horário, fica neutro. */
export function mealMoment(time: string): MealMoment {
  if (!/^\d{2}:\d{2}/.test(time)) return 'unknown';
  const hour = Number(time.slice(0, 2)) + Number(time.slice(3, 5)) / 60;
  if (hour >= 4 && hour < 9.5) return 'breakfast';
  if (hour >= 9.5 && hour < 11.25) return 'snack';
  if (hour >= 11.25 && hour < 15) return 'lunch';
  if (hour >= 15 && hour < 18) return 'afternoon';
  return 'dinner';
}
