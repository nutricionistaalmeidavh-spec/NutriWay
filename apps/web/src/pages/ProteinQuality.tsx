import { origin } from '@/lib/food-source';
import { useState, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  proteinQuality,
  referencePatterns,
  parseHubEvidence,
  validateEvidence,
  essentialGroups,
  type Evidence,
  type ProteinInput,
} from '../../../../packages/shared/src/protein-quality';
import { literatureEvidence } from '../../../../packages/shared/src/protein-literature';
import { ilealEvidence } from '../../../../packages/shared/src/protein-ileal';
import { bundledEvidence } from '../../../../packages/shared/src/protein-evidence';
import type { Snapshot } from '../../../../packages/shared/src/planning';
const css = 'nw-field w-full';
const fmt = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const labels = {
  histidine: 'Histidina',
  isoleucine: 'Isoleucina',
  leucine: 'Leucina',
  lysine: 'Lisina',
  methionine_cysteine: 'Metionina + cisteína',
  phenylalanine_tyrosine: 'Fenilalanina + tirosina',
  threonine: 'Treonina',
  tryptophan: 'Triptofano',
  valine: 'Valina',
};
type Item = {
  id: string;
  name: string;
  code: string;
  source: string;
  proteinG: number | null;
  grams: number;
  protein100g: number | null;
};
function itemsFrom(snap: Snapshot) {
  const result = new Map<string, Item>();
  for (const meal of snap.meals)
    for (const i of meal.items) {
      const f = i.food,
        old = result.get(f.id),
        n = f.nutrients.protein;
      result.set(f.id, {
        id: f.id,
        name: f.name,
        source: f.source,
        code: f.code,
        protein100g: n,
        grams: (old?.grams ?? 0) + i.grams,
        proteinG: n === null || old?.proteinG === null ? null : (old?.proteinG ?? 0) + (n * i.grams) / 100,
      });
    }
  return [...result.values()];
}
export function ProteinQuality({ snapshot }: { snapshot: Snapshot }) {
  const items = useMemo(() => itemsFrom(snapshot), [snapshot]);
  const [meal, setMeal] = useState('all'),
    [extra, setExtra] = useState<Evidence[]>([]),
    [picked, setPicked] = useState<Record<string, Evidence>>({}),
    [query, setQuery] = useState<Record<string, string>>({}),
    [review, setReview] = useState(false),
    [simulation, setSimulation] = useState(false),
    [diaRef, setDiaRef] = useState<'infant2013' | 'child2013' | 'over3_2013'>('over3_2013'),
    [error, setError] = useState(''),
    [status, setStatus] = useState(''),
    [comp, setComp] = useState<File | null>(null),
    [corr, setCorr] = useState<File | null>(null);
  const active =
    meal === 'all' ? items : itemsFrom({ meals: snapshot.meals.filter((_, i) => String(i) === meal) });
  const evidence = useMemo(
    () => [
      ...new Map(
        [...bundledEvidence, ...extra, ...(simulation ? [...ilealEvidence, ...literatureEvidence] : [])].map(
          (e) => [e.id, e],
        ),
      ).values(),
    ],
    [extra, simulation],
  );
  let result: ReturnType<typeof proteinQuality> | null = null,
    problem = '';
  if (review) {
    try {
      if (active.some((i) => i.proteinG === null))
        throw Error('Proteína desconhecida em pelo menos um alimento. Revise a composição.');
      const input: ProteinInput[] = active.map((i) => ({
        proteinG: i.proteinG!,
        aaMgPerG: picked[i.id]?.aaMgPerG ?? {},
        fecalFraction: picked[i.id]?.fecalFraction,
        ilealMgPerG: picked[i.id]?.ilealMgPerG,
      }));
      result = proteinQuality(input, referencePatterns.preschool1991, referencePatterns[diaRef]);
    } catch (e) {
      problem = e instanceof Error ? e.message : 'Falha no cálculo';
    }
  }
  async function importHub() {
    setError('');
    setStatus('');
    setReview(false);
    try {
      if (!comp || !corr || comp.size > 15000000 || corr.size > 20000000)
        throw Error('Selecione os dois CSV (até 15 e 20 MB).');
      const rows = parseHubEvidence(await comp.text(), await corr.text());
      if (!rows.length) throw Error('Nenhuma evidência fecal verdadeira associada.');
      setExtra((old) => [...old.filter((x) => x.origin !== 'hub'), ...rows]);
      setStatus(rows.length + ' observações adicionais disponíveis nesta sessão.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Importação inválida');
    }
  }
  async function importJson(file: File) {
    setError('');
    setStatus('');
    setReview(false);
    try {
      if (file.size > 5000000) throw Error('JSON acima de 5 MB.');
      const rows = JSON.parse(await file.text());
      if (!Array.isArray(rows) || !rows.length || rows.length > 5000)
        throw Error('Esperada lista de evidências (1–5000).');
      const parsed = rows.map((r: Evidence) => validateEvidence(r));
      if (parsed.some((r) => r.origin !== 'manual')) throw Error('Use origem manual em perfis normalizados.');
      setExtra((old) => [...old.filter((x) => x.origin !== 'manual'), ...parsed]);
      setStatus(parsed.length + ' perfis normalizados disponíveis nesta sessão.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Arquivo inválido');
    }
  }
  return (
    <Card className="gap-4">
      <CardTitle>Qualidade proteica — AAS, PDCAAS e DIAAS</CardTitle>
      <p className="text-sm text-muted-foreground">
        Base incorporada: {bundledEvidence.filter((e) => e.fecalFraction !== undefined).length} observações
        fecais e {bundledEvidence.filter((e) => e.ilealMgPerG !== undefined).length} perfis ileais (podem ser
        parciais) do Protein Quality Hub, além de {ilealEvidence.length} perfis ileais parciais do Hub, além
        de {literatureEvidence.length} referências médias da literatura (simulação opcional). Escolha uma
        evidência compatível com cada alimento, processamento e composição. Não há correspondência automática
        por nome. A análise não altera o plano nem armazena dados clínicos fora da sessão.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
          Escopo da análise
          <select
            aria-label="Escopo da análise"
            className={css}
            value={meal}
            onChange={(e) => {
              setMeal(e.target.value);
              setReview(false);
            }}
          >
            <option value="all">Plano completo</option>
            {snapshot.meals.map((m, i) => (
              <option key={i} value={i}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
          Referência DIAAS
          <select
            aria-label="Referência DIAAS"
            className={css}
            value={diaRef}
            onChange={(e) => {
              setDiaRef(e.target.value as typeof diaRef);
              setReview(false);
            }}
          >
            <option value="over3_2013">FAO 2013 — acima de 3 anos</option>
            <option value="child2013">FAO 2013 — 6 meses a 3 anos</option>
            <option value="infant2013">FAO 2013 — 0 a 6 meses</option>
          </select>
        </label>
      </div>
      <p className="text-xs text-muted-foreground">
        AAS e PDCAAS: padrão pré-escolar FAO/WHO 1991 (não aplicável a lactentes). DIAAS: escore bruto sem
        truncamento, não é adequação de ingestão. Confirme a população de referência.
      </p>
      <label className="flex gap-2 items-start text-sm">
        <input
          type="checkbox"
          checked={simulation}
          onChange={(e) => {
            setSimulation(e.target.checked);
            setReview(false);
            if (!e.target.checked)
              setPicked((old) =>
                Object.fromEntries(
                  Object.entries(old).filter(
                    ([, x]) => x.origin !== 'literature' && !x.id.startsWith('ileal-'),
                  ),
                ),
              );
          }}
        />
        Permitir análise exploratória dos perfis ileais parciais do Hub e médias de fontes proteicas (Herreman
        et al., 2020). Os pares sulfurados/aromáticos não são inferidos. Não equivale a medir um alimento
        específico e não é adequada para alegação regulatória.
      </label>
      <details className="rounded-lg border p-3">
        <summary className="cursor-pointer font-medium">Importar referências adicionais (offline)</summary>
        <div className="mt-3 flex flex-col gap-3">
          <p className="text-sm">
            Arquivos originais:{' '}
            <a
              className="underline"
              href="https://github.com/NutrientInstitute/protein-quality-hub"
              target="_blank"
              rel="noreferrer"
            >
              Protein Quality Hub
            </a>{' '}
            ·{' '}
            <a
              className="underline"
              href="https://data.mendeley.com/datasets/gz3cx7d5f4/1"
              target="_blank"
              rel="noreferrer"
            >
              Mendeley DIAAS (CC BY 4.0)
            </a>
            . O Hub é importado por NI_ID; não converte coeficiente fecal em ileal.
          </p>
          <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
            EAA_composition.csv
            <input
              className={css}
              type="file"
              accept=".csv"
              onChange={(e) => setComp(e.target.files?.[0] ?? null)}
            />
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
            Correction Factors - full data.csv
            <input
              className={css}
              type="file"
              accept=".csv"
              onChange={(e) => setCorr(e.target.files?.[0] ?? null)}
            />
          </label>
          <Button disabled={!comp || !corr} onClick={() => void importHub()}>
            Importar CSV do Hub
          </Button>
          <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
            Perfis normalizados JSON (incluindo DIAAS)
            <input
              className={css}
              type="file"
              accept=".json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void importJson(file);
              }}
            />
          </label>
          <p className="text-xs">
            Formato: lista de objetos com id, name, fdcId, protein100g, aaMgPerG (mg/g proteína),
            fecalFraction (0–1, opcional), ilealMgPerG (mg digestível/g proteína, opcional), species, source,
            compositionSource, method, measurementIds e origin=manual. Utilize as chaves:{' '}
            {essentialGroups.join(', ')}. Para DIAAS, use dados ileais verdadeiros e grupos
            sulfurados/aromáticos já somados corretamente; não importe escores finais como coeficientes.
          </p>
        </div>
      </details>
      {error && <p role="alert">{error}</p>}
      {status && <p role="status">{status}</p>}
      {active.map((i) => {
        const q = query[i.id] ?? '',
          match = evidence
            .filter((e) =>
              q
                ? e.name.toLowerCase().includes(q.toLowerCase()) || e.fdcId === q || e.id.includes(q)
                : i.source === 'USDA' && e.fdcId === i.code,
            )
            .slice(0, 60),
          chosen = picked[i.id];
        return (
          <div key={i.id} className="flex flex-col gap-2 border-t pt-4">
            <strong>{i.name}</strong>
            <p className="text-sm">
              {fmt(i.grams)} g · proteína {i.proteinG === null ? 'desconhecida' : fmt(i.proteinG) + ' g'} ·{' '}
              {origin(i)}
            </p>
            {i.proteinG === 0 ? (
              <p className="text-xs">Sem proteína quantificada neste item.</p>
            ) : (
              <>
                <label className="flex min-w-0 flex-col gap-1 text-sm">
                  Buscar evidência para {i.name}
                  <Input
                    value={q}
                    onChange={(e) => setQuery((old) => ({ ...old, [i.id]: e.target.value }))}
                    placeholder="Nome na fonte, FDC ID ou NI_ID"
                  />
                </label>
                <select
                  aria-label={'Evidência ' + i.name}
                  className={css}
                  value={chosen?.id ?? ''}
                  onChange={(e) => {
                    const row = match.find((x) => x.id === e.target.value);
                    setPicked((old) => {
                      const next = { ...old };
                      if (row) next[i.id] = row;
                      else delete next[i.id];
                      return next;
                    });
                    setReview(false);
                  }}
                >
                  <option value="">Não associada</option>
                  {chosen && !match.some((e) => e.id === chosen.id) && (
                    <option value={chosen.id}>
                      {chosen.name} · {chosen.species}
                    </option>
                  )}
                  {match.map((e, j) => (
                    <option key={e.id + '-' + j} value={e.id}>
                      {e.name} · {e.species} · {e.id}
                    </option>
                  ))}
                </select>
                {chosen && (
                  <div className="rounded-lg bg-muted p-3 text-xs break-words">
                    <p>
                      <strong>{chosen.name}</strong> · FDC {chosen.fdcId || 'não informado'} · proteína de
                      referência {chosen.protein100g === null ? 'não informada' : fmt(chosen.protein100g)}{' '}
                      g/100 g (plano: {i.protein100g === null ? '—' : fmt(i.protein100g)}).
                    </p>
                    <p>
                      Espécie: {chosen.species}. Método: {chosen.method}
                    </p>
                    <p>
                      Digestibilidade fecal:{' '}
                      {chosen.fecalFraction === undefined ? 'ausente' : fmt(chosen.fecalFraction * 100) + '%'}
                      . Perfil ileal: {chosen.ilealMgPerG ? 'fornecido' : 'ausente'}.
                    </p>
                    <p>Estudo: {chosen.source}</p>
                    <p>Composição: {chosen.compositionSource}</p>
                  </div>
                )}
              </>
            )}
          </div>
        );
      })}
      <label className="flex gap-2 items-start text-sm">
        <input type="checkbox" checked={review} onChange={(e) => setReview(e.target.checked)} />
        Conferi todos os vínculos selecionados, preparo, população, método e origem. Perfis não associados
        permanecem sem cobertura.
      </label>
      {problem && <p role="alert">{problem}</p>}
      {result && (
        <>
          {active.some((i) => picked[i.id]?.origin === 'literature') && (
            <p role="status" className="rounded-lg border p-2 text-sm">
              Simulação exploratória — utiliza médias de materiais proteicos, não dados específicos do
              alimento ou preparo. O DIAAS é aproximado.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { name: 'AAS', value: result.aas, coverage: result.aaCoverage },
              {
                name: 'PDCAAS',
                value: result.pdcaas,
                coverage: Math.min(result.aaCoverage, result.fecalCoverage),
              },
              { name: 'DIAAS', value: result.diaas, coverage: result.ilealCoverage },
            ].map((r) => (
              <div className="rounded-xl border p-3" key={r.name}>
                <p className="text-sm font-semibold">{r.name}</p>
                <p className="text-xl font-bold">{r.value ? fmt(r.value.score) + '%' : 'Indisponível'}</p>
                <p className="text-xs">Cobertura: {fmt(r.coverage * 100)}% da proteína</p>
                {r.value && <p className="text-xs">Limitante: {labels[r.value.limiting]}</p>}
              </div>
            ))}
          </div>
          {result.diaas && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr>
                    <th>Grupo</th>
                    <th>Razão digestível (%)</th>
                  </tr>
                </thead>
                <tbody>
                  {result.diaas.ratios.map((r) => (
                    <tr key={r.group} className="border-t">
                      <td>{labels[r.group]}</td>
                      <td>{fmt(r.score)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      <p className="text-xs text-muted-foreground">
        Nenhum escore é estimado por média de índices publicados. Ausência de dados impede o cálculo
        correspondente. Revisão profissional obrigatória.
      </p>
    </Card>
  );
}
