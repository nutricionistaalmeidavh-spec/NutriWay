export const sourceLabel: Record<string, string> = { PROPRIO: 'Próprio', RECEITA: 'Receita' };
/** Origem legível: TACO/USDA mantêm o código oficial; cadastros próprios não expõem o identificador interno. */
export const origin = (f: { source: string; code?: string | number }) =>
  sourceLabel[f.source] ?? [f.source, f.code].filter(Boolean).join(' · ');
