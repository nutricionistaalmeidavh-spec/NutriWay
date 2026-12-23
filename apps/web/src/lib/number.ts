/**
 * Arredonda para no máximo duas casas decimais, só para exibir/pré-preencher campos.
 * Remove o ruído de ponto flutuante (139.04999999999998 → 139.05) sem mudar o valor guardado.
 */
export function twoDecimals(value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
