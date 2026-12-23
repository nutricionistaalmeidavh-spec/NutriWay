import { restrictionGroupsOf } from '../../../../packages/shared/src/restrictions.ts';

const negative =
  /^(?:nenhum|nega\b|nada\b|sem (?:alergia|restri|intoler|avers|queixa|relato|particular)|n[ãa]o (?:h[áa]|tem|possui|relat|inform|refere|apresenta))/i;
const lead =
  /^(?:(?:tem|possui|apresenta|refere|relata|com)\s+)?(?:(?:alergias?|al[ée]rgic[oa]s?|intoler[âa]ncias?|intolerantes?|restri[çc](?:[ãa]o|[õo]es)|hipersensibilidade)(?:\s+(?:alimentar(?:es)?|severa|grave|leve))?\s+(?:ao|aos|às|à|a|de|do|da|com)\s+|sem\s+|n[ãa]o\s+(?:pode|come|tolera|consome)(?:\s+(?:comer|consumir))?\s+|evitar?\s+)/i;

/**
 * Sugere termos de restrição a partir do texto livre da anamnese.
 * São só sugestões: quem inclui no plano é o profissional, e o texto original continua à vista.
 */
export function restrictionTerms(text: string) {
  const terms = new Map<string, string>();
  for (const part of text.replace(/\([^)]*\)/g, ' ').split(/[;,.\n/]| e /)) {
    const phrase = part.replace(/^\s*[a-zà-ú ]+:\s*/i, '').trim();
    if (!phrase || negative.test(phrase)) continue;
    const term = phrase.replace(lead, '').trim();
    const group = restrictionGroupsOf(term).length > 0;
    if (term.length < 3 || term.length > 40 || (!group && term.split(/\s+/).length > 4)) continue;
    if (/^(?:derivados|outros|etc|similares)$/i.test(term)) continue;
    terms.set(term.toLocaleLowerCase('pt-BR'), term);
  }
  return [...terms.values()].slice(0, 12);
}
