// Herreman L, Nommensen P, Pennings B, Laus MC. Food Sci Nutr. 2020;8:5379–5391.
// DOI 10.1002/fsn3.1809, Table 2, Creative Commons Attribution. Adaptation: rounded mean ratios converted to mg/g protein.
import { essentialGroups, referencePatterns, type Evidence } from './protein-quality.ts';
const rows: [string, (number | null)[], (number | null)[]][] = [
  [
    'Milho / Corn',
    [110, 90, 162, 36, 126, 140, 86, 52, 90],
    [29.7, 14.6, 58.2, 14.9, 22.2, 42.8, 10.2, 35.4, 14.4],
  ],
  ['Arroz / Rice', [93, 89, 80, 47, 104, 119, 75, 114, 95], [7, 17.4, 12.4, 2.3, 11, 29.6, 4.1, 28.6, 18]],
  [
    'Trigo / Wheat',
    [118, 91, 87, 48, 127, 109, 78, 127, 92],
    [21.7, 10.5, 11.1, 10.6, 19.4, 16.9, 7.1, 17.8, 9.8],
  ],
  [
    'Cânhamo / Hemp',
    [124, 106, 85, 54, 121, 131, 87, null, 99],
    [null, null, null, null, null, null, null, null, null],
  ],
  [
    'Fava / Faba bean',
    [108, 106, 95, 95, 55, 119, 91, 68, 83],
    [4.1, 2.2, 5.4, 4.3, 5.1, 3.4, 6.2, 7.8, 2.2],
  ],
  [
    'Aveia / Oat',
    [91, 100, 94, 57, 151, 135, 85, 110, 102],
    [11.4, 4.2, 4.9, 5.8, 52.9, 9.2, 5.9, 17.2, 3.4],
  ],
  ['Colza / Rapeseed', [107, 90, 78, 67, 125, 92, 97, 106, 92], [8, 4.9, 5, 10.3, 14.3, 12.3, 6.5, 9.4, 4.6]],
  [
    'Tremoço / Lupin',
    [121, 104, 89, 75, 68, 121, 97, 72, 78],
    [16.1, 27.2, 19.3, 12.3, 12.7, 35.6, 22.7, 22.5, 14.6],
  ],
  [
    'Ervilha / Pea',
    [99, 101, 87, 110, 70, 116, 94, 77, 83],
    [9.7, 13.1, 11.5, 10.8, 12.3, 16.3, 7.9, 7.1, 9.8],
  ],
  ['Canola', [105, 93, 79, 72, 121, 97, 97, 112, 87], [6.9, 9.9, 7.8, 9.2, 10.4, 6.1, 12.2, 19.5, 9.1]],
  ['Soja / Soy', [119, 124, 102, 96, 91, 147, 105, 132, 95], [9.4, 8.3, 6.1, 9, 11.5, 8.3, 6, 21.1, 7.3]],
  [
    'Proteína de batata / Potato',
    [100, 156, 143, 122, 115, 210, 165, 128, 138],
    [7.3, 9.2, 11.2, 4.6, 6, 18.2, 12, 13.7, 5.1],
  ],
  ['Gelatina / Gelatin', [34, 34, 35, 60, 27, 36, 46, 2, 46], [9.5, 10.6, 8.7, 11.5, 10.3, 13, 4.9, 3, 8.6]],
  ['Whey', [85, 166, 138, 131, 132, 101, 174, 180, 116], [10.8, 23.2, 22.9, 25.2, 21.6, 14, 22.8, 47, 14.3]],
  [
    'Ovo / Egg',
    [101, 129, 103, 133, 123, 144, 106, 129, 105],
    [11.7, 25.5, 16.2, 58.4, 53.2, 18.9, 14.1, 49.7, 32.3],
  ],
  [
    'Caseína / Casein',
    [147, 153, 141, 134, 117, 201, 130, 159, 148],
    [9.4, 4.3, 6.6, 4.3, 5, 8, 4.3, 13.4, 2.7],
  ],
  [
    'Suíno / Pork',
    [197, 153, 122, 157, 128, 148, 145, 144, 117],
    [13.6, 11.1, 9.2, 10.7, 10.7, 10.4, 10.1, 17.1, 9],
  ],
];
export const literatureEvidence: Evidence[] = rows.map(([name, means, sd], i) => ({
  id: 'herreman2020-' + i,
  fdcId: '',
  name: name + ' — média de materiais proteicos (simulação)',
  protein100g: null,
  aaMgPerG: {},
  ilealMgPerG: Object.fromEntries(
    essentialGroups.flatMap((k, j) =>
      means[j] === null ? [] : [[k, (means[j]! * referencePatterns.child2013[k]) / 100]],
    ),
  ),
  species: 'suínos em crescimento',
  source:
    'Herreman et al. 2020, Tabela 2, DOI 10.1002/fsn3.1809, licença CC BY; médias de razões DIAA, não medições de um alimento específico.',
  compositionSource:
    'Múltiplos materiais proteicos (sementes, farinhas, concentrados e isolados); concentração por 100 g não informada nesta tabela.',
  method:
    'Digestibilidade ileal padronizada (SID); média de razões arredondadas, conversão com padrão FAO 6 meses–3 anos. Desvio-padrão (%): ' +
    essentialGroups.map((k, j) => k + '=' + String(sd[j] ?? 'NA')).join('; '),
  measurementIds: ['Table2-' + name],
  origin: 'literature',
}));
