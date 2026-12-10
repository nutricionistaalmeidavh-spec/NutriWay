/** Demo only: no clinical composition data inferred from calories. */
export interface PreviewItem {
  alimento: string;
  medida: string;
  kcal: number;
  porcoes?: number;
}
export function itemEnergy(item: PreviewItem): number {
  const q = item.porcoes ?? 1;
  if (!Number.isFinite(q) || q <= 0 || !Number.isFinite(item.kcal) || item.kcal < 0)
    throw new Error('Porção inválida');
  return item.kcal * q;
}
export function energyMessage(total: number, target: number): string {
  const d = Math.round(target - total);
  return d === 0
    ? 'Meta energética de exemplo atingida.'
    : d > 0
      ? 'Faltam ' + d.toLocaleString('pt-BR') + ' kcal para a meta de exemplo.'
      : 'Excede a meta de exemplo em ' + (-d).toLocaleString('pt-BR') + ' kcal.';
}
