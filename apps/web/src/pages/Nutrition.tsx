import { riskText } from '../../../../packages/shared/src/usda-risks';
import {
  useTrail,
  currentPatient,
  rememberPatient,
  useRemembered,
  useDestination,
  useDraftGuard,
  mayLeave,
  displayDateTime,
} from '@/lib/journey';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '@/lib/api';
import { AnamnesisNotes, useAnamnesisNotes } from './AnamnesisNotes';
import { moveItem } from '@/lib/reorder';
import { origin, sourceLabel } from '@/lib/food-source';
import { Link } from 'react-router-dom';
import { preferredWorkspace } from '@/lib/workspace-preference';
import { ChevronDown, ChevronRight, GripVertical, Plus, Undo2, ShieldCheck, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ClinicalDialog, Coverage, ClinicalHelp, RowMenu } from '@/components/ui/clinical-surfaces';
import { MealIcon, PageTitle, type Area } from '@/components/ui/tone-icon';
import { macroTone, tones } from '@/lib/tones';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  technicalSheet,
  type SheetIngredient,
  type Periodization,
} from '../../../../packages/shared/src/consolidation';
import {
  nutrientKeys,
  normalize,
  planSummary,
  portionGrams,
  recipeNutrition,
  type Food,
  type Nutrients,
  type Draft,
  type Meal,
  type PlanItem,
  type Total,
} from '../../../../packages/shared/src/nutrition';
import { restrictionGroups, restrictionGroupsOf } from '../../../../packages/shared/src/restrictions';
type Workspace = { id: string; nome: string; papel: string };
type Patient = { id: string; nome: string; arquivado: number };
type Consultation = { id: string; paciente_id: string; data: string; nome: string };
type PlanRow = {
  id: string;
  paciente_id: string;
  titulo: string;
  estado: string;
  versao: number;
  revision: number;
  paciente: string;
};
type Summary = ReturnType<typeof planSummary>;
type Detail = {
  id: string;
  patientId: string;
  familyId: string;
  version: number;
  revision: number;
  status: string;
  draft: Draft;
  snapshot: Summary | null;
  summary: Summary;
};
const css = 'nw-field w-full min-w-0';
const labels = {
  kcal: 'Energia (kcal)',
  protein: 'Proteínas (g)',
  carb: 'Carboidratos (g)',
  fat: 'Lipídeos (g)',
  fiber: 'Fibras (g)',
};
const fmt = (v: number | null | undefined) =>
  v == null ? 'Não informado' : v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const split = (v: string) =>
  v
    .split(';')
    .map((x) => x.trim())
    .filter(Boolean);
const emptyN = (): Nutrients => ({ kcal: null, protein: null, carb: null, fat: null, fiber: null });
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
      {label}
      {children}
    </label>
  );
}
function TextField({
  label,
  value,
  onChange,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
}) {
  return (
    <Field label={label}>
      <Input value={value} type={type} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}
function NumberField({
  label,
  value,
  onChange,
  min = 0,
}: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  min?: number;
}) {
  return (
    <Field label={label}>
      <Input
        type="number"
        step="any"
        min={min}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
      />
    </Field>
  );
}
function TotalValue({ total }: { total: Total }) {
  return total.value === null ? (
    <span>
      {fmt(total.subtotal)}{' '}
      <span className="text-xs text-muted-foreground">
        parcial · {total.known}/{total.count}
      </span>
    </span>
  ) : (
    <>{fmt(total.value)}</>
  );
}
function useWorkspace() {
  const [spaces, setSpaces] = useState<Workspace[]>([]),
    [workspace, setWorkspace] = useState(''),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true;
    api<{ items: Workspace[] }>('/workspaces')
      .then((r) => {
        if (live) {
          setSpaces(r.items);
          setWorkspace(preferredWorkspace(r.items)?.id ?? '');
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, []);
  return {
    spaces,
    workspace,
    setWorkspace,
    error,
    loading,
    write: spaces.find((x) => x.id === workspace)?.papel !== 'viewer',
  };
}
function NutritionShell({
  area,
  title,
  description,
  children,
}: {
  area: Area;
  title: string;
  description: string;
  children: (w: string, write: boolean) => ReactNode;
}) {
  const w = useWorkspace();
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <header>
        <PageTitle area={area}>{title}</PageTitle>
        <p className="text-sm text-muted-foreground">{description}</p>
      </header>
      {w.loading ? (
        <p role="status">Carregando consultórios…</p>
      ) : !w.workspace ? (
        <Card>
          <p role="status">{w.error || 'Nenhum consultório disponível.'}</p>
          <Button asChild>
            <Link to="/clinica">Entrar no consultório</Link>
          </Button>
        </Card>
      ) : (
        <>
          <div key={w.workspace}>{children(w.workspace, w.write)}</div>
        </>
      )}
    </div>
  );
}
export function Foods() {
  return (
    <NutritionShell
      area="/alimentos"
      title="Alimentos e receitas"
      description="597 TACO + 500 USDA · valores por 100 g · catálogo offline e alimentos do consultório"
    >
      {(w, write) => <Catalog w={w} write={write} />}
    </NutritionShell>
  );
}
function useCatalog(w: string, catalog = false) {
  const key = catalog ? w + ':catalog:' : '';
  const [q, setQ] = useRemembered<string>(key && key + 'q', ''),
    [source, setSource] = useRemembered<string>(key && key + 'source', ''),
    [offset, setOffset] = useRemembered<number>(key && key + 'offset', 0),
    [items, setItems] = useState<Food[]>([]),
    [total, setTotal] = useState(0),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(''),
    [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      setError('');
      void api<{ items: Food[]; total: number }>(
        '/w/' + w + '/foods?' + new URLSearchParams({ q, source, offset: String(offset) }),
      )
        .then((r) => {
          if (active) {
            setItems(r.items);
            setTotal(r.total);
          }
        })
        .catch((e) => {
          if (active) setError(e.message);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [w, q, source, offset, reload]);
  return {
    q,
    setQ: (v: string) => {
      setQ(v);
      setOffset(0);
    },
    source,
    setSource: (v: string) => {
      setSource(v);
      setOffset(0);
    },
    offset,
    setOffset,
    items,
    total,
    loading,
    error,
    refresh: () => setReload((x) => x + 1),
  };
}
function FoodSearch({ w, onPick }: { w: string; onPick: (f: Food) => void }) {
  const c = useCatalog(w);
  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-card p-3">
      <TextField label="Buscar alimento no catálogo" value={c.q} onChange={c.setQ} />
      {c.loading ? (
        <p role="status" className="text-sm">
          Buscando…
        </p>
      ) : c.error ? (
        <p role="alert">{c.error}</p>
      ) : (
        <div className="max-h-56 overflow-y-auto">
          {c.items.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onPick(f)}
              className="block w-full border-b p-2 text-left text-sm hover:bg-accent"
            >
              <strong>{f.name}</strong>
              <span className="block text-xs text-muted-foreground">
                {origin(f)} · {fmt(f.nutrients.kcal)} kcal/100 g
              </span>
            </button>
          ))}
          {!c.items.length && (
            <p className="text-sm">{c.q.trim() ? 'Nenhum alimento encontrado.' : 'Buscando alimentos…'}</p>
          )}
        </div>
      )}
      <div className="flex items-center justify-between gap-2 text-xs">
        <Button
          size="sm"
          variant="outline"
          disabled={!c.offset}
          onClick={() => c.setOffset(Math.max(0, c.offset - 100))}
        >
          Anterior
        </Button>
        <span>{c.total} resultados</span>
        <Button
          size="sm"
          variant="outline"
          disabled={c.offset + 100 >= c.total}
          onClick={() => c.setOffset(c.offset + 100)}
        >
          Próxima
        </Button>
      </div>
    </div>
  );
}
function Catalog({ w, write }: { w: string; write: boolean }) {
  const c = useCatalog(w, true);
  const [tab, setTab] = useState<'list' | 'food' | 'recipe' | 'import'>('list'),
    [selected, setSelected] = useState<Food | null>(null),
    [gallery, setGallery] = useRemembered<boolean>(w + ':catalog:gallery', false),
    [message, setMessage] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const base = '/w/' + w;
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha');
    } finally {
      setBusy(false);
    }
  }
  useTrail({ list: '', food: 'Novo alimento', recipe: 'Ficha técnica', import: 'Importação' }[tab]);
  const done = (message: string) => {
    setMessage(message);
    setTab('list');
    c.refresh();
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {(['list', 'food', 'recipe', 'import'] as const)
          .filter((t) => write || t === 'list')
          .map((t) => (
            <Button
              key={t}
              variant={tab === t ? 'default' : 'outline'}
              onClick={() => {
                if (tab !== t && !mayLeave()) return;
                setTab(t);
                setSelected(null);
              }}
            >
              {
                { list: 'Catálogo', food: 'Novo alimento', recipe: 'Nova receita', import: 'Importar USDA' }[
                  t
                ]
              }
            </Button>
          ))}
      </div>
      {message && (
        <p role="status" className="rounded-lg border bg-card p-3">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-lg border border-destructive p-3 text-destructive">
          {error}
        </p>
      )}
      {(tab === 'list' || tab === 'food') && (
        <div className="grid min-w-0 gap-4">
          <Card className="gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField label="Buscar por nome, código ou grupo" value={c.q} onChange={c.setQ} />
              <Field label="Fonte">
                <select
                  aria-label="Fonte"
                  className={css}
                  value={c.source}
                  onChange={(e) => c.setSource(e.target.value)}
                >
                  <option value="">Todas</option>
                  {['TACO', 'USDA', 'PROPRIO', 'RECEITA'].map((s) => (
                    <option key={s} value={s}>
                      {sourceLabel[s] ?? s}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <a
              className="text-sm underline underline-offset-4"
              href="https://tbca.net.br/base-dados/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Consultar TBCA no site da USP (abre em nova aba)
            </a>
            {c.error && <p role="alert">{c.error}</p>}
            <div className="flex flex-wrap items-center gap-2">
              <p role="status" className="nw-quiet mr-auto">
                {c.total} resultados · {c.loading ? 'carregando' : 'por 100 g'}
              </p>
              {(c.q || c.source) && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    c.setQ('');
                    c.setSource('');
                    c.setOffset(0);
                  }}
                >
                  Limpar filtros
                </Button>
              )}
              <Button
                size="sm"
                variant={!gallery ? 'default' : 'outline'}
                aria-pressed={!gallery}
                onClick={() => setGallery(false)}
              >
                Lista
              </Button>
              <Button
                size="sm"
                variant={gallery ? 'default' : 'outline'}
                aria-pressed={gallery}
                onClick={() => setGallery(true)}
              >
                Galeria
              </Button>
            </div>
            {gallery ? (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {c.items.map((f) => (
                  <button key={f.id} className="nw-gallery-item" onClick={() => setSelected(f)}>
                    <span className="text-xs font-semibold text-primary">
                      {f.recipe ? 'Receita' : f.group || 'Alimento'}
                    </span>
                    <strong>{f.name}</strong>
                    <span className="text-sm">{fmt(f.nutrients.kcal)} kcal / 100 g</span>
                    <span className="text-xs text-muted-foreground">
                      {sourceLabel[f.source] ?? [f.source, f.edition].filter(Boolean).join(' · ')}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="max-h-[560px] overflow-auto">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 bg-card">
                    <tr>
                      {['Alimento', 'Fonte', 'kcal', 'P (g)', 'C (g)', 'G (g)'].map((x, i) => (
                        <th key={x} className={i > 1 ? 'nw-num p-2' : i === 1 ? 'p-2 max-sm:hidden' : 'p-2'}>
                          {x}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {c.items.map((f) => (
                      <tr key={f.id} className="border-b hover:bg-accent">
                        <td className="p-2">
                          <button
                            className="text-left font-medium text-primary"
                            onClick={() => setSelected(f)}
                          >
                            {f.name}
                          </button>
                          <p className="text-xs text-muted-foreground">
                            {f.brand}
                            <span className="sm:hidden">
                              {f.brand ? ' · ' : ''}
                              {origin(f)}
                            </span>
                          </p>
                        </td>
                        <td className="p-2 text-xs max-sm:hidden text-muted-foreground">{origin(f)}</td>
                        {(['kcal', 'protein', 'carb', 'fat'] as const).map((k) => (
                          <td className="nw-num p-2" key={k}>
                            {fmt(f.nutrients[k])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!c.items.length && !c.loading && <p className="p-3">Nenhum alimento encontrado.</p>}
              </div>
            )}
            {gallery && !c.items.length && !c.loading && <p>Nenhum alimento encontrado.</p>}
            <div className="flex justify-between gap-2">
              <Button
                variant="outline"
                disabled={!c.offset}
                onClick={() => c.setOffset(Math.max(0, c.offset - 100))}
              >
                Anterior
              </Button>
              <Button
                variant="outline"
                disabled={c.offset + 100 >= c.total}
                onClick={() => c.setOffset(c.offset + 100)}
              >
                Próxima
              </Button>
            </div>
          </Card>
          {selected && (
            <ClinicalDialog title={selected.name} variant="drawer" onClose={() => setSelected(null)}>
              <Card tone="inset" className="gap-3">
                <CardTitle>Composição nutricional por 100 g</CardTitle>
                {selected ? (
                  <>
                    <p className="text-sm">
                      {sourceLabel[selected.source] ??
                        [selected.source, selected.edition, 'código ' + selected.code]
                          .filter(Boolean)
                          .join(' · ')}
                    </p>
                    {nutrientKeys.map((k) => (
                      <div key={k} className="flex justify-between gap-2 text-sm">
                        <span>{labels[k]}</span>
                        <strong>{fmt(selected.nutrients[k])}</strong>
                      </div>
                    ))}
                    <p className="text-xs text-muted-foreground">
                      Traços: {selected.traces.join(', ') || 'nenhum marcado'}. Alérgenos:{' '}
                      {selected.allergens === null
                        ? riskText(selected) || 'não informados'
                        : selected.allergens.join(', ') || 'nenhum declarado pelo cadastro'}
                      .
                    </p>
                    {selected.measures.map((m) => (
                      <p key={m.name} className="text-sm">
                        {m.name}: {fmt(m.grams)} g
                      </p>
                    ))}
                    {Object.entries(selected.micros).length > 0 && (
                      <details>
                        <summary className="cursor-pointer font-medium text-sm">Vitaminas e minerais</summary>
                        {Object.entries(selected.micros).map(([k, v]) => (
                          <div key={k} className="flex justify-between gap-2 text-xs py-1">
                            <span>{k}</span>
                            <span>{fmt(v)}</span>
                          </div>
                        ))}
                      </details>
                    )}
                    {selected.recipe && (
                      <>
                        <p className="font-medium">
                          Ficha técnica · {selected.recipe.category || 'Preparação'} ·{' '}
                          {selected.recipe.servings ?? 1} porções
                        </p>
                        <p>
                          Rendimento: {fmt(selected.recipe.yieldGrams)} g ·{' '}
                          {fmt(selected.recipe.yieldGrams / (selected.recipe.servings ?? 1))} g/porção
                        </p>
                        <p>Preparo: {selected.recipe.prepMinutes ?? 'Não informado'} min</p>
                        {selected.recipe.ingredients.map((i, j) => (
                          <p key={j} className="text-sm">
                            {i.food.name} · bruto {fmt(i.grossGrams ?? i.grams)} g · líquido {fmt(i.grams)} g
                          </p>
                        ))}
                        <p className="whitespace-pre-wrap text-sm">{selected.recipe.instructions}</p>
                      </>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Selecione um alimento para ver a composição, fonte e medidas.
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Fontes: TACO (NEPA/UNICAMP, 2011) e USDA FoodData Central (SR Legacy, 2018). Valores em
                  traços ou ausentes não são zeros.
                </p>
              </Card>
            </ClinicalDialog>
          )}
        </div>
      )}
      {tab === 'food' && (
        <ClinicalDialog protect title="Novo alimento" onClose={() => setTab('list')} busy={busy}>
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <NewFood
            busy={busy}
            onSave={(data) =>
              void run(async () => {
                await api(base + '/foods', 'POST', data);
                done('Alimento cadastrado.');
              })
            }
          />
        </ClinicalDialog>
      )}
      {tab === 'recipe' && (
        <Recipe
          w={w}
          busy={busy}
          onSave={(data) =>
            void run(async () => {
              await api(base + '/recipes', 'POST', data);
              done('Receita cadastrada.');
            })
          }
        />
      )}
      {tab === 'import' && (
        <ImportUSDA
          busy={busy}
          onSave={(edition, items) =>
            void run(async () => {
              let inserted = 0,
                existing = 0;
              for (let i = 0; i < items.length; i += 20) {
                const r = await api<{ inserted: number; existing: number }>(
                  base + '/foods/import-usda',
                  'POST',
                  { edition, licenseConfirmed: true, items: items.slice(i, i + 20) },
                );
                inserted += r.inserted;
                existing += r.existing;
              }
              done('Importação: ' + inserted + ' novos, ' + existing + ' existentes.');
            })
          }
        />
      )}
    </div>
  );
}
function NewFood({ busy, onSave }: { busy: boolean; onSave: (data: unknown) => void }) {
  const [name, setName] = useState(''),
    [brand, setBrand] = useState(''),
    [group, setGroup] = useState(''),
    [n, setN] = useState<Nutrients>(emptyN),
    [known, setKnown] = useState(false),
    [allergens, setAllergens] = useState(''),
    [measures, setMeasures] = useState<{ name: string; grams: number | null }[]>([]);
  return (
    <Card className="gap-4">
      <CardTitle>Cadastro de alimento próprio</CardTitle>
      <div className="grid gap-3 sm:grid-cols-3">
        <TextField label="Nome do alimento" value={name} onChange={setName} />
        <TextField label="Marca (opcional)" value={brand} onChange={setBrand} />
        <TextField label="Grupo" value={group} onChange={setGroup} />
      </div>
      <h3 className="font-semibold">Composição por 100 g</h3>
      <div className="grid gap-3 sm:grid-cols-3">
        {nutrientKeys.map((k) => (
          <NumberField
            key={k}
            label={labels[k]}
            value={n[k]}
            onChange={(v) => setN((old) => ({ ...old, [k]: v }))}
          />
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Deixe em branco o nutriente que não consta na fonte.</p>
      <label className="flex gap-2 text-sm">
        <input type="checkbox" checked={known} onChange={(e) => setKnown(e.target.checked)} />
        Informação de alérgenos conferida no rótulo/fonte
      </label>
      {known && (
        <TextField label="Alérgenos declarados (separe por ;)" value={allergens} onChange={setAllergens} />
      )}
      <h3 className="font-semibold">Medidas caseiras verificadas</h3>
      {measures.map((m, i) => (
        <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <TextField
            label="Medida"
            value={m.name}
            onChange={(v) => setMeasures((old) => old.map((x, j) => (i === j ? { ...x, name: v } : x)))}
          />
          <NumberField
            label="Gramas por medida"
            value={m.grams}
            onChange={(v) => setMeasures((old) => old.map((x, j) => (i === j ? { ...x, grams: v } : x)))}
          />
          <Button variant="danger" onClick={() => setMeasures((old) => old.filter((_, j) => i !== j))}>
            Remover
          </Button>
        </div>
      ))}
      <Button variant="outline" onClick={() => setMeasures((old) => [...old, { name: '', grams: null }])}>
        Adicionar medida
      </Button>
      <Button
        disabled={busy || !name.trim() || measures.some((m) => !m.name || !m.grams || m.grams <= 0)}
        onClick={() =>
          onSave({ name, brand, group, nutrients: n, allergens: known ? split(allergens) : null, measures })
        }
      >
        Salvar alimento
      </Button>
    </Card>
  );
}
function Recipe({ w, busy, onSave }: { w: string; busy: boolean; onSave: (data: unknown) => void }) {
  const [name, setName] = useState(''),
    [category, setCategory] = useState(''),
    [minutes, setMinutes] = useState<number | null>(null),
    [servings, setServings] = useState<number | null>(1),
    [yieldGrams, setYield] = useState<number | null>(null),
    [instructions, setInstructions] = useState(''),
    [ingredients, setIngredients] = useState<SheetIngredient[]>([]);
  useDraftGuard(
    !!(name || category || minutes || servings !== 1 || yieldGrams || instructions || ingredients.length),
    'A ficha técnica ainda não foi salva.',
    busy,
  );
  let values: Nutrients | null = null,
    sheet: ReturnType<typeof technicalSheet> | null = null;
  try {
    if (yieldGrams && servings) {
      values = recipeNutrition(
        ingredients.map((i) => ({ grams: i.grams, nutrients: i.food.nutrients })),
        yieldGrams,
      );
      sheet = technicalSheet(ingredients, yieldGrams, servings);
    }
  } catch {}
  const patch = (j: number, p: Partial<SheetIngredient>) =>
    setIngredients((old) => old.map((x, k) => (k === j ? { ...x, ...p } : x)));
  return (
    <Card className="gap-4">
      <CardTitle>Ficha técnica de preparação</CardTitle>
      <p className="text-sm text-muted-foreground">
        {ingredients.length} {ingredients.length === 1 ? 'ingrediente' : 'ingredientes'} · {servings ?? '—'}{' '}
        {servings === 1 ? 'porção' : 'porções'} ·{' '}
        {yieldGrams && servings
          ? fmt(yieldGrams / servings) + ' g por porção'
          : 'Informe o rendimento e as porções'}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="Nome da receita" value={name} onChange={setName} />
        <TextField label="Categoria" value={category} onChange={setCategory} />
        <NumberField label="Tempo de preparo (min)" value={minutes} onChange={setMinutes} />
        <NumberField label="Número de porções" value={servings} onChange={setServings} />
      </div>
      <FoodSearch
        w={w}
        onPick={(food) => {
          if (!food.recipe)
            setIngredients((old) => [...old, { food, grams: 100, grossGrams: 100, pricePerKg: null }]);
        }}
      />
      {ingredients.map((i, j) => (
        <div key={j} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-2">
          <strong className="sm:col-span-2">{i.food.name}</strong>
          <NumberField
            label="Peso bruto (g)"
            value={i.grossGrams ?? i.grams}
            onChange={(v) => patch(j, { grossGrams: v ?? 0 })}
          />
          <NumberField
            label="Peso líquido comestível (g)"
            value={i.grams}
            onChange={(v) => patch(j, { grams: v ?? 0 })}
          />
          <NumberField
            label="Preço/kg (R$)"
            value={i.pricePerKg ?? null}
            onChange={(v) => patch(j, { pricePerKg: v })}
          />
          <p className="text-sm self-end">
            FC: {i.grams > 0 ? fmt((i.grossGrams ?? i.grams) / i.grams) : '—'}
          </p>
          <Button variant="danger" onClick={() => setIngredients((old) => old.filter((_, k) => j !== k))}>
            Remover
          </Button>
        </div>
      ))}
      <NumberField label="Rendimento final medido (g)" value={yieldGrams} onChange={setYield} />
      <Field label="Modo de preparo">
        <textarea
          className={css}
          rows={4}
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
        />
      </Field>
      {sheet && values && (
        <div className="grid gap-3 rounded-xl bg-muted p-4 sm:grid-cols-2">
          <p>Peso bruto: {fmt(sheet.grossGrams)} g</p>
          <p>Peso líquido: {fmt(sheet.netGrams)} g</p>
          <p>Índice de cocção: {fmt(sheet.cookingYield)}</p>
          <p>Porção: {fmt(sheet.portionGrams)} g</p>
          <p>Custo total: {sheet.totalCost === null ? 'Não informado' : 'R$ ' + fmt(sheet.totalCost)}</p>
          <p>Custo/porção: {sheet.portionCost === null ? 'Não informado' : 'R$ ' + fmt(sheet.portionCost)}</p>
          {nutrientKeys.map((k) => (
            <p key={k}>
              {labels[k]} por 100 g: <strong>{fmt(values![k])}</strong> · por porção:{' '}
              {fmt(values![k] === null ? null : (values![k]! * sheet.portionGrams) / 100)}
            </p>
          ))}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Composição pelo peso líquido e rendimento medido. Custo pelo peso bruto. Não aplica retenção de
        nutrientes por cocção.
      </p>
      <Button
        disabled={busy || !name.trim() || !sheet || !values}
        onClick={() =>
          onSave({
            name,
            category,
            prepMinutes: minutes,
            servings,
            yieldGrams,
            instructions,
            ingredients: ingredients.map((i) => ({
              foodId: i.food.id,
              grams: i.grams,
              grossGrams: i.grossGrams,
              pricePerKg: i.pricePerKg,
            })),
          })
        }
      >
        Salvar receita
      </Button>
    </Card>
  );
}

function ImportUSDA({
  busy,
  onSave,
}: {
  busy: boolean;
  onSave: (edition: string, items: unknown[]) => void;
}) {
  const [edition, setEdition] = useState(''),
    [raw, setRaw] = useState(''),
    [confirmed, setConfirmed] = useState(false),
    [error, setError] = useState('');
  useDraftGuard(!!(edition || raw || confirmed), 'Há dados de importação ainda não processados.', busy);
  return (
    <Card className="gap-3">
      <CardTitle>Importar dados USDA FoodData Central</CardTitle>
      <p className="text-sm text-muted-foreground">
        Importação explícita de JSON normalizado (CC0), não exige chave de API. Informe a edição do conjunto
        de dados; cada registro deve conter code FDC, name, nutrients por 100 g e, opcionalmente, group,
        brand, micros, allergens e measures. Dados desconhecidos: null.
      </p>
      <TextField label="Edição do conjunto de dados" value={edition} onChange={setEdition} />
      <Field label="Arquivo JSON normalizado">
        <input
          type="file"
          accept=".json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (file && file.size <= 5000000) {
              setRaw(await file.text());
              setError('');
            } else setError('Selecione um JSON de até 5 MB.');
          }}
        />
      </Field>
      <Field label="JSON (lista de alimentos)">
        <textarea
          className={css}
          rows={5}
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          placeholder={
            '[{"code":"123","name":"Alimento","nutrients":{"kcal":null,"protein":null,"carb":null,"fat":null,"fiber":null}}]'
          }
        />
      </Field>
      <label className="flex gap-2 text-sm">
        <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
        Conferi que os registros vieram do USDA FDC e os valores estão por 100 g.
      </label>
      {error && <p role="alert">{error}</p>}
      <Button
        disabled={busy || !confirmed || !edition || !raw}
        onClick={() => {
          try {
            const a = JSON.parse(raw);
            if (!Array.isArray(a) || !a.length || a.length > 2000)
              throw Error('Informe uma lista de 1 a 2000 registros.');
            onSave(edition, a);
          } catch (e) {
            setError(e instanceof Error ? e.message : 'JSON inválido');
          }
        }}
      >
        Importar catálogo
      </Button>
    </Card>
  );
}
function fetchPlanContext(base: string) {
  return Promise.all([
    api<{ items: Patient[] }>(base + '/patients'),
    api<{ items: Consultation[] }>(base + '/consultations'),
    api<{ items: PlanRow[] }>(base + '/diet-plans'),
  ]);
}
export function DietPlans() {
  return (
    <NutritionShell
      area="/dietas"
      title="Planos alimentares"
      description="Editor clínico · composição rastreável · revisão profissional antes da publicação"
    >
      {(w, write) => <Plans w={w} write={write} />}
    </NutritionShell>
  );
}
function Plans({ w, write }: { w: string; write: boolean }) {
  const base = '/w/' + w;
  const target = useDestination(w);
  const [filter, setFilter] = useState('');
  const [draftFilter, setOnlyDrafts] = useRemembered<boolean>(w + ':drafts', false);
  const [override, setOverride] = useState<boolean | null>(target ? target.action === 'drafts' : null);
  const onlyDrafts = override ?? draftFilter;
  const [newPlan, setNewPlan] = useState(false);
  const [patients, setPatients] = useState<Patient[]>([]),
    [consults, setConsults] = useState<Consultation[]>([]),
    [rows, setRows] = useState<PlanRow[]>([]),
    [patient, setPatient] = useState(''),
    [consult, setConsult] = useState(''),
    [title, setTitle] = useState('Plano alimentar'),
    [mode, setMode] = useState('blank'),
    [detail, setDetail] = useState<Detail | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const visiblePatient = detail?.patientId || filter;
  useTrail((detail ? 'Editor · ' : '') + (patients.find((p) => p.id === visiblePatient)?.nome ?? ''));
  useEffect(() => {
    if (visiblePatient) rememberPatient(w, visiblePatient);
  }, [w, visiblePatient]);
  async function load() {
    const [p, c, r] = await fetchPlanContext(base);
    setPatients(p.items);
    setConsults(c.items);
    setRows(r.items);
  }
  useEffect(() => {
    let live = true;
    fetchPlanContext(base)
      .then(async ([p, c, r]) => {
        if (!live) return;
        setPatients(p.items);
        setConsults(c.items);
        setRows(r.items);
        if (!target) {
          const last = currentPatient(w);
          if (p.items.some((p) => p.id === last && !p.arquivado)) setFilter(last);
          return;
        }
        const owner = p.items.find((x) => x.id === target.patient);
        if (target.patient && !owner) {
          setError('Paciente indisponível neste consultório.');
          return;
        }
        if (owner) {
          setFilter(owner.id);
          if (!owner.arquivado) setPatient(owner.id);
        }
        if (target.plan) {
          const row = r.items.find((x) => x.id === target.plan && x.paciente_id === target.patient);
          if (!row) {
            setError('Plano indisponível para este paciente.');
            return;
          }
          const record = await api<Detail>(base + '/diet-plans/' + row.id);
          if (live && record.patientId === target.patient) setDetail(record);
        } else if (target.action === 'create' && write && !owner?.arquivado) {
          if (target.visit && c.items.some((x) => x.id === target.visit && x.paciente_id === owner?.id)) {
            setConsult(target.visit);
            setMode('recall');
          }
          setNewPlan(true);
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [base, target, write, w]);
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha');
    } finally {
      setBusy(false);
    }
  }
  const visible = rows.filter(
    (r) => (!filter || r.paciente_id === filter) && (!onlyDrafts || r.estado === 'rascunho'),
  );
  async function open(id: string) {
    setDetail(await api<Detail>(base + '/diet-plans/' + id));
  }
  return (
    <div className="flex flex-col gap-4">
      {error && (
        <p role="alert" className="rounded-lg border border-destructive p-3">
          {error}
        </p>
      )}
      {detail ? (
        <PlanEditor
          key={detail.id + '-' + detail.status}
          w={w}
          detail={detail}
          patientName={patients.find((p) => p.id === detail.patientId)?.nome ?? 'Paciente indisponível'}
          write={write}
          onClose={() => {
            setDetail(null);
            void run(load);
          }}
          onRefresh={open}
        />
      ) : (
        <>
          {write && (
            <div className="flex justify-end">
              <Button
                onClick={() => {
                  setPatient(patients.find((p) => p.id === filter && !p.arquivado)?.id ?? '');
                  setConsult('');
                  setMode('blank');
                  setNewPlan(true);
                }}
              >
                Novo plano
              </Button>
            </div>
          )}
          {write && newPlan && (
            <ClinicalDialog protect title="Novo plano" onClose={() => setNewPlan(false)} busy={busy}>
              {error && (
                <p role="alert" className="text-destructive">
                  {error}
                </p>
              )}
              {write ? (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Paciente">
                      <select
                        aria-label="Paciente"
                        className={css}
                        value={patient}
                        onChange={(e) => {
                          setPatient(e.target.value);
                          setConsult('');
                        }}
                      >
                        <option value="">Selecionar paciente</option>
                        {patients
                          .filter((p) => !p.arquivado)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.nome}
                            </option>
                          ))}
                      </select>
                    </Field>
                    <TextField label="Título do plano" value={title} onChange={setTitle} />
                    <Field label="Origem">
                      <select
                        aria-label="Origem"
                        className={css}
                        value={mode}
                        onChange={(e) => setMode(e.target.value)}
                      >
                        <option value="blank">Em branco</option>
                        <option value="model">Modelo de refeições</option>
                        <option value="recall">Recordatório da consulta</option>
                      </select>
                    </Field>
                    {mode === 'recall' && (
                      <Field label="Consulta com recordatório">
                        <select
                          aria-label="Consulta com recordatório"
                          className={css}
                          value={consult}
                          onChange={(e) => setConsult(e.target.value)}
                        >
                          <option value="">Selecionar consulta</option>
                          {consults
                            .filter((c) => c.paciente_id === patient)
                            .map((c) => (
                              <option key={c.id} value={c.id}>
                                {displayDateTime(c.data)}
                              </option>
                            ))}
                        </select>
                      </Field>
                    )}
                  </div>
                  <Button
                    disabled={busy || !patient || !title.trim() || (mode === 'recall' && !consult)}
                    onClick={() =>
                      void run(async () => {
                        const r = await api<{ id: string }>(base + '/diet-plans', 'POST', {
                          patientId: patient,
                          title,
                          mode,
                          consultationId: consult,
                        });
                        await open(r.id);
                        setNewPlan(false);
                      })
                    }
                  >
                    <Plus size={16} />
                    Criar rascunho
                  </Button>
                </>
              ) : (
                <p>Seu perfil permite apenas consulta.</p>
              )}
            </ClinicalDialog>
          )}
          <Card className="gap-3">
            <CardTitle>Prescrições e rascunhos</CardTitle>
            <div className="flex flex-wrap items-center gap-3">
              <label className="min-w-0 grow text-sm">
                Filtrar prescrições por paciente
                <select
                  className={css}
                  value={filter}
                  onChange={(e) => {
                    setFilter(e.target.value);
                    rememberPatient(w, e.target.value);
                  }}
                >
                  <option value="">Todos os pacientes</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                <input
                  type="checkbox"
                  checked={onlyDrafts}
                  onChange={(e) => {
                    setOverride(null);
                    setOnlyDrafts(e.target.checked);
                  }}
                />{' '}
                Somente rascunhos
              </label>
            </div>
            {visible.length ? (
              visible.map((r) => (
                <button
                  type="button"
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-left hover:bg-accent"
                  onClick={() => void run(() => open(r.id))}
                >
                  <div>
                    <strong>{r.titulo}</strong>
                    <p className="text-sm text-muted-foreground">
                      {r.paciente} · versão {r.versao}
                    </p>
                  </div>
                  <Badge
                    variant={
                      r.estado === 'rascunho' ? 'warning' : r.estado === 'publicado' ? 'secondary' : 'muted'
                    }
                  >
                    {r.estado}
                  </Badge>
                </button>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">
                {filter || onlyDrafts ? 'Nenhum plano com estes filtros.' : 'Nenhum plano cadastrado.'}
              </p>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
function PlanEditor({
  patientName,
  w,
  detail,
  write,
  onClose,
  onRefresh,
}: {
  w: string;
  detail: Detail;
  patientName: string;
  write: boolean;
  onClose: () => void;
  onRefresh: (id: string) => Promise<void>;
}) {
  const path = '/w/' + w + '/diet-plans/' + detail.id;
  const [draft, setDraft] = useState(detail.draft),
    [revision, setRevision] = useState(detail.revision),
    [summarySaved, setSummarySaved] = useState(detail.summary),
    [foods, setFoods] = useState<Map<string, Food>>(
      () =>
        new Map(
          detail.summary.meals.flatMap((m) =>
            m.items.flatMap((i) => [
              [i.food.id, i.food] as const,
              ...i.alternatives.map((a) => [a.food.id, a.food] as const),
            ]),
          ),
        ),
    ),
    [history, setHistory] = useState<Draft[]>([]),
    [saved, setSaved] = useState(detail.draft),
    [autosaving, setAutosaving] = useState(false),
    [lastSaved, setLastSaved] = useState(''),
    [retry, setRetry] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [picker, setPicker] = useState<{ meal: number; item?: number; recall?: number } | null>(null),
    [incomplete, setIncomplete] = useState(false),
    [targets, setTargets] = useState(false),
    [labelsRead, setLabels] = useState(false);
  const [periodOpen, setPeriodOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [collapsedMeals, setCollapsedMeals] = useState<number[]>([]);
  const [dragMeal, setDragMeal] = useState<number | null>(null);
  const editable = write && detail.status === 'rascunho';
  const dirty = draft !== saved;
  const anamnesis = useAnamnesisNotes('/w/' + w, detail.patientId);
  useDraftGuard(dirty, 'Há alterações não salvas no plano de ' + patientName + '.', busy);
  const [dragFood, setDragFood] = useState<{ meal: number; item: number } | null>(null);
  const remember = (f: Food) => setFoods((old) => new Map(old).set(f.id, f));
  const update = (fn: (d: Draft) => Draft) => {
    if (!editable) return;
    setHistory((old) => [...old.slice(-39), draft]);
    setDraft(fn(draft));
    setPicker(null);
    setIncomplete(false);
    setTargets(false);
    setLabels(false);
  };
  const patchMeal = (m: number, fn: (x: Meal) => Meal) =>
    update((d) => ({ ...d, reviewed: false, meals: d.meals.map((x, j) => (j === m ? fn(x) : x)) }));
  const patchItem = (m: number, i: number, fn: (x: PlanItem) => PlanItem) =>
    patchMeal(m, (x) => ({ ...x, items: x.items.map((a, j) => (j === i ? fn(a) : a)) }));
  const current = useMemo(() => {
    try {
      return planSummary(
        {
          ...draft,
          restrictions: split(draft.restrictions.join(';')),
          aversions: split(draft.aversions.join(';')),
        },
        foods,
      );
    } catch {
      return null;
    }
  }, [draft, foods]);
  const summary = editable ? current : summarySaved;
  // Planos publicados antes dos grupos não têm esta lista.
  const labelCheck = summary?.labelCheck ?? [];
  const groups = [...new Set(split(draft.restrictions.join(';')).flatMap(restrictionGroupsOf))];
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha');
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    const sent = draft;
    const r = await api<Summary & { revision: number }>(path, 'PUT', {
      revision,
      draft: {
        ...draft,
        restrictions: split(draft.restrictions.join(';')),
        aversions: split(draft.aversions.join(';')),
      },
    });
    setRevision(r.revision);
    setSummarySaved(r);
    setSaved(sent);
    setRetry(false);
    setLastSaved('Salvo às ' + new Date().toLocaleTimeString('pt-BR'));
    return r.revision;
  }
  // Título, refeições e quantidades incompletos ficam na tela até o profissional terminar de preencher.
  const complete = !!current && !!draft.title.trim() && draft.meals.every((m) => m.name.trim());
  useEffect(() => {
    if (!editable || !dirty || busy || retry || !complete) return;
    const timer = setTimeout(() => {
      setBusy(true);
      setAutosaving(true);
      void save()
        .catch(() => setRetry(true))
        .finally(() => {
          setAutosaving(false);
          setBusy(false);
        });
    }, 2500);
    return () => clearTimeout(timer);
  });
  const saveStatus = !editable
    ? ''
    : autosaving
      ? 'Salvando…'
      : retry
        ? 'Não foi possível salvar. Use Salvar rascunho.'
        : dirty
          ? complete
            ? 'Alterações a salvar…'
            : 'Complete título, refeições e quantidades para salvar'
          : lastSaved;
  function pick(f: Food) {
    if (!picker) return;
    remember(f);
    const { meal, item, recall } = picker;
    const grams =
      recall !== undefined
        ? normalize(draft.unmapped[recall].unit) === 'g'
          ? (draft.unmapped[recall].quantity ?? 0)
          : 0
        : 100;
    if (recall !== undefined)
      update((d) => ({
        ...d,
        reviewed: false,
        unmapped: d.unmapped.filter((_, j) => j !== recall),
        meals: d.meals.map((m, j) =>
          j === meal ? { ...m, items: [...m.items, { foodId: f.id, grams, substitutions: [] }] } : m,
        ),
      }));
    else if (item !== undefined)
      patchItem(meal, item, (i) => ({
        ...i,
        substitutions: [...i.substitutions, { foodId: f.id, grams: 100 }],
      }));
    else
      patchMeal(meal, (m) => ({
        ...m,
        items: [...m.items, { foodId: f.id, grams: 100, substitutions: [] }],
      }));
    setPicker(null);
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="nw-plan-tools">
        <header
          id="nw-plan-actions"
          className="nw-editor-header flex flex-wrap items-center justify-between gap-3"
        >
          <div>
            <p className="font-semibold text-primary">{patientName}</p>
            <h1 className="text-xl font-semibold">{draft.title}</h1>
            <p className="text-sm text-muted-foreground">
              Versão {detail.version} · revisão {revision} · {detail.status}
            </p>
            <p role="status" className="nw-quiet nw-save-status" data-failed={retry}>
              {saveStatus}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => {
                if (mayLeave()) onClose();
              }}
            >
              Voltar
            </Button>
            {editable && (
              <Button
                disabled={busy || !current}
                onClick={() =>
                  void run(async () => {
                    await save();
                    setNotice('Rascunho salvo.');
                  })
                }
              >
                Salvar rascunho
              </Button>
            )}
            {!editable && (
              <Button variant="blue" asChild>
                <Link to="/documentos" state={{ workspace: w, patient: detail.patientId, plan: detail.id }}>
                  Preparar documento
                </Link>
              </Button>
            )}
            {editable && (
              <Button
                variant="outline"
                disabled={!history.length || busy}
                onClick={() => {
                  setDraft(history[history.length - 1]);
                  setHistory((h) => h.slice(0, -1));
                  setIncomplete(false);
                  setTargets(false);
                  setLabels(false);
                }}
              >
                <Undo2 size={16} />
                Desfazer
              </Button>
            )}
            {write && (
              <Button
                variant="lilac"
                disabled={busy || dirty}
                onClick={() =>
                  void run(async () => {
                    const r = await api<{ id: string }>(path + '/duplicate', 'POST', {});
                    await onRefresh(r.id);
                  })
                }
              >
                Duplicar
              </Button>
            )}
            {write && !editable && (
              <Button
                onClick={() =>
                  void run(async () => {
                    const r = await api<{ id: string }>(path + '/revise', 'POST', {});
                    await onRefresh(r.id);
                  })
                }
              >
                Nova versão
              </Button>
            )}
          </div>
        </header>
        {summary && (
          <div className="nw-summary" role="region" aria-label="Metas e macronutrientes">
            <strong>
              <TotalValue total={summary.totals.kcal} /> kcal
            </strong>
            <span>Meta {draft.targetKcal == null ? 'não definida' : fmt(draft.targetKcal) + ' kcal'}</span>
            {(['protein', 'carb', 'fat'] as const).map((k) => (
              <span key={k} className={'nw-macro ' + tones[macroTone[k]]}>
                <span className="nw-macro-full">{labels[k]}</span>
                <abbr className="nw-macro-short" title={labels[k]}>
                  {{ protein: 'Prot.', carb: 'Carb.', fat: 'Lip.' }[k]}
                </abbr>{' '}
                <TotalValue total={summary.totals[k]} />
                <span className="nw-macro-short"> g</span>
              </span>
            ))}
            <Button
              size="sm"
              variant="outline"
              onClick={() => document.getElementById('nw-review')?.scrollIntoView({ block: 'start' })}
            >
              Revisar{' '}
              {summary.restrictions.length
                ? '· bloqueio'
                : labelCheck.length && !labelsRead
                  ? '· rótulos'
                  : ''}
            </Button>
            <Button
              className="nw-return"
              size="sm"
              variant="outline"
              onClick={() => document.getElementById('nw-plan-actions')?.scrollIntoView()}
            >
              Ações
            </Button>
          </div>
        )}
      </div>
      {notice && (
        <p role="status" data-tone="success" className="rounded-lg border p-3">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-lg border border-destructive p-3">
          {error}
        </p>
      )}
      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_310px]">
        <fieldset disabled={!editable || (busy && !autosaving)} className="flex min-w-0 flex-col gap-4">
          <Card className="gap-3">
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_170px]">
              <TextField
                label="Título"
                value={draft.title}
                onChange={(v) => update((d) => ({ ...d, title: v, reviewed: false }))}
              />
              <NumberField
                label="Meta diária (kcal)"
                value={draft.targetKcal}
                onChange={(v) => update((d) => ({ ...d, targetKcal: v, reviewed: false }))}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Restrições clínicas (separe por ;)">
                <Input
                  value={draft.restrictions.join(';')}
                  onChange={(e) =>
                    update((d) => ({ ...d, restrictions: e.target.value.split(';'), reviewed: false }))
                  }
                />
              </Field>
              <Field label="Aversões (separe por ;)">
                <Input
                  value={draft.aversions.join(';')}
                  onChange={(e) =>
                    update((d) => ({ ...d, aversions: e.target.value.split(';'), reviewed: false }))
                  }
                />
              </Field>
            </div>
            {groups.map((g) => (
              <p key={g} className="nw-hint">
                <strong>{restrictionGroups[g].label}:</strong> bloqueia {restrictionGroups[g].reach}.
              </p>
            ))}
            <AnamnesisNotes
              state={anamnesis}
              restrictions={draft.restrictions}
              onAdd={
                editable
                  ? (term) =>
                      update((d) => ({
                        ...d,
                        reviewed: false,
                        restrictions: [...split(d.restrictions.join(';')), term],
                      }))
                  : undefined
              }
            />
            <Field label="Orientações">
              <textarea
                className={css}
                rows={2}
                value={draft.notes}
                onChange={(e) => update((d) => ({ ...d, notes: e.target.value, reviewed: false }))}
              />
            </Field>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
              <p className="text-sm">
                <strong>Periodização nutricional</strong>{' '}
                <span className="text-muted-foreground">
                  {draft.periodization ? draft.periodization.label : 'opcional · não configurada'}
                </span>
              </p>
              <Button size="sm" variant="aqua" onClick={() => setPeriodOpen(true)}>
                Configurar periodização
              </Button>
            </div>
          </Card>
          {periodOpen && (
            <ClinicalDialog
              title="Periodização nutricional"
              variant="drawer"
              onClose={() => setPeriodOpen(false)}
            >
              <Card className="gap-3">
                <label className="flex gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={Boolean(draft.periodization)}
                    onChange={(e) =>
                      update((d) => ({
                        ...d,
                        reviewed: false,
                        periodization: e.target.checked
                          ? {
                              kind: 'training',
                              label: 'Treino',
                              targetKcal: null,
                              proteinG: null,
                              carbG: null,
                              fatG: null,
                            }
                          : undefined,
                      }))
                    }
                  />
                  Definir metas específicas para este tipo de dia
                </label>
                {draft.periodization && (
                  <>
                    <Field label="Tipo de dia">
                      <select
                        aria-label="Tipo de dia"
                        className={css}
                        value={draft.periodization.kind}
                        onChange={(e) =>
                          update((d) => ({
                            ...d,
                            reviewed: false,
                            periodization: {
                              ...d.periodization!,
                              kind: e.target.value as Periodization['kind'],
                            },
                          }))
                        }
                      >
                        <option value="training">Treino</option>
                        <option value="rest">Descanso</option>
                        <option value="competition">Competição</option>
                        <option value="custom">Personalizado</option>
                      </select>
                    </Field>
                    <TextField
                      label="Identificação do dia"
                      value={draft.periodization.label}
                      onChange={(v) =>
                        update((d) => ({
                          ...d,
                          reviewed: false,
                          periodization: { ...d.periodization!, label: v },
                        }))
                      }
                    />
                    <div className="grid gap-2 sm:grid-cols-2">
                      {(['targetKcal', 'proteinG', 'carbG', 'fatG'] as const).map((k, i) => (
                        <NumberField
                          key={k}
                          label={['Energia (kcal)', 'Proteínas (g)', 'Carboidratos (g)', 'Gorduras (g)'][i]}
                          value={draft.periodization![k]}
                          onChange={(v) =>
                            update((d) => ({
                              ...d,
                              reviewed: false,
                              periodization: { ...d.periodization!, [k]: v },
                            }))
                          }
                        />
                      ))}
                    </div>
                    <p className="text-xs">
                      Crie planos distintos para treino e descanso e selecione cada versão no calendário.
                      Metas não alteram automaticamente os alimentos.
                    </p>
                  </>
                )}
              </Card>
            </ClinicalDialog>
          )}
          {draft.unmapped.length > 0 && (
            <Card className="gap-3">
              <CardTitle>Recordatório a revisar</CardTitle>
              <p className="text-sm text-muted-foreground">
                Selecione o alimento correto e revise as gramas. Não há conversão automática de medidas
                relatadas.
              </p>
              {draft.unmapped.map((r, i) => (
                <div key={i} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                  <div>
                    <strong>{r.food}</strong>
                    <p className="text-xs">
                      {r.meal} · {r.quantity ?? 'não informada'} {r.unit}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => {
                      let m = draft.meals.findIndex((x) => x.name === r.meal);
                      if (m < 0) m = 0;
                      setPicker({ meal: m, recall: i });
                    }}
                  >
                    Mapear
                  </Button>
                  <Button
                    variant="danger"
                    onClick={() => {
                      if (confirm('Excluir este item do recordatório do plano?'))
                        update((d) => ({
                          ...d,
                          reviewed: false,
                          unmapped: d.unmapped.filter((_, j) => i !== j),
                        }));
                    }}
                  >
                    Excluir
                  </Button>
                </div>
              ))}
            </Card>
          )}
          {draft.meals.map((m, mi) => (
            <Card
              key={mi}
              className="nw-meal gap-2"
              onDragOver={(e) => {
                if (editable && dragMeal !== null) e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (editable && !busy && dragMeal !== null) {
                  update((d) => ({ ...d, reviewed: false, meals: moveItem(d.meals, dragMeal, mi) }));
                  setCollapsedMeals([]);
                }
                setDragMeal(null);
              }}
            >
              <div className="nw-meal-head">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-expanded={!collapsedMeals.includes(mi)}
                  aria-label={
                    (collapsedMeals.includes(mi) ? 'Expandir ' : 'Recolher ') + (m.name || 'refeição')
                  }
                  onClick={() =>
                    setCollapsedMeals((old) =>
                      old.includes(mi) ? old.filter((i) => i !== mi) : [...old, mi],
                    )
                  }
                >
                  {collapsedMeals.includes(mi) ? <ChevronRight size={18} /> : <ChevronDown size={18} />}
                </Button>
                <span className="nw-meal-icon">
                  <MealIcon time={m.time} />
                </span>
                <Input
                  aria-label={'Nome da refeição ' + (mi + 1)}
                  className="nw-meal-name"
                  value={m.name}
                  onChange={(e) => patchMeal(mi, (x) => ({ ...x, name: e.target.value }))}
                />
                <Input
                  aria-label={'Horário de ' + (m.name || 'refeição')}
                  className="nw-meal-time"
                  type="time"
                  value={m.time}
                  onChange={(e) => patchMeal(mi, (x) => ({ ...x, time: e.target.value }))}
                />
                <Input
                  aria-label={'Meta em kcal de ' + (m.name || 'refeição')}
                  className="nw-meal-target"
                  type="number"
                  step="any"
                  min={0}
                  placeholder="Meta"
                  title="Meta da refeição em kcal"
                  value={m.targetKcal ?? ''}
                  onChange={(e) =>
                    patchMeal(mi, (x) => ({
                      ...x,
                      targetKcal: e.target.value === '' ? null : Number(e.target.value),
                    }))
                  }
                />
                <p className="nw-meal-total">
                  <strong>
                    {summary ? (
                      <TotalValue
                        total={
                          summary.meals[mi]?.totals.kcal ?? { value: 0, subtotal: 0, count: 0, known: 0 }
                        }
                      />
                    ) : (
                      '—'
                    )}{' '}
                    kcal
                  </strong>
                  <span>
                    {m.targetKcal != null && 'meta ' + fmt(m.targetKcal) + ' · '}
                    {m.items.length} {m.items.length === 1 ? 'item' : 'itens'}
                  </span>
                </p>
                {editable && (
                  <div className="nw-meal-actions">
                    <span
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', String(mi));
                        setDragMeal(mi);
                      }}
                      onDragEnd={() => setDragMeal(null)}
                      className="nw-grip"
                      title="Arrastar refeição"
                      aria-hidden="true"
                    >
                      <GripVertical size={18} />
                    </span>
                    <RowMenu
                      label={'Ações de ' + (m.name || 'refeição')}
                      items={[
                        ...[-1, 1].map((step) => ({
                          text: step < 0 ? 'Mover refeição para cima' : 'Mover refeição para baixo',
                          disabled: step < 0 ? mi === 0 : mi === draft.meals.length - 1,
                          onSelect: () => {
                            update((d) => ({
                              ...d,
                              reviewed: false,
                              meals: moveItem(d.meals, mi, mi + step),
                            }));
                            setCollapsedMeals([]);
                          },
                        })),
                        {
                          text: 'Remover refeição',
                          danger: true,
                          disabled: draft.meals.length <= 1 || draft.unmapped.some((r) => r.meal === m.name),
                          onSelect: () => {
                            if (confirm(`Remover “${m.name}” e todos os alimentos dessa refeição do plano?`))
                              update((d) => ({
                                ...d,
                                reviewed: false,
                                meals: d.meals.filter((_, j) => mi !== j),
                              }));
                          },
                        },
                      ]}
                    />
                  </div>
                )}
              </div>
              <div
                hidden={collapsedMeals.includes(mi)}
                className={collapsedMeals.includes(mi) ? 'hidden' : 'flex flex-col'}
              >
                {m.items.map((i, ii) => {
                  const f = foods.get(i.foodId);
                  const name = f?.name ?? 'Alimento indisponível';
                  const energy = (food: Food | undefined, grams: number) =>
                    food?.nutrients.kcal == null
                      ? 'kcal não informada'
                      : fmt((food.nutrients.kcal * grams) / 100) + ' kcal';
                  return (
                    <div
                      key={ii}
                      className="nw-food-row"
                      onDragOver={(event) => {
                        if (dragFood?.meal === mi) event.preventDefault();
                      }}
                      onDrop={(event) => {
                        if (!editable || busy || dragFood?.meal !== mi) return;
                        event.preventDefault();
                        event.stopPropagation();
                        patchMeal(mi, (x) => ({ ...x, items: moveItem(x.items, dragFood.item, ii) }));
                        setDragFood(null);
                      }}
                    >
                      {editable && (
                        <span
                          className="nw-grip"
                          title="Arrastar na refeição"
                          aria-hidden="true"
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData('text/plain', String(ii));
                            setDragFood({ meal: mi, item: ii });
                          }}
                          onDragEnd={() => setDragFood(null)}
                        >
                          <GripVertical size={16} />
                        </span>
                      )}
                      <div className="nw-food-name">
                        <strong>{name}</strong>
                        <p>
                          {f ? origin(f) + ' · ' : ''}
                          {energy(f, i.grams)}
                        </p>
                      </div>
                      <span className="nw-grams">
                        <Input
                          aria-label={'Gramas de ' + name}
                          type="number"
                          step="any"
                          min={0.001}
                          value={i.grams}
                          onChange={(e) =>
                            patchItem(mi, ii, (x) => ({ ...x, grams: Number(e.target.value) || 0 }))
                          }
                        />
                        <span aria-hidden="true">g</span>
                      </span>
                      {editable && f && f.measures.length > 0 && (
                        <select
                          aria-label={'Usar medida caseira de ' + name}
                          className="nw-field nw-measure"
                          value=""
                          onChange={(e) => {
                            const measure =
                              e.target.value === '' ? undefined : f.measures[Number(e.target.value)];
                            if (measure)
                              patchItem(mi, ii, (x) => ({ ...x, grams: portionGrams(1, measure.grams) }));
                          }}
                        >
                          <option value="">Usar medida</option>
                          {f.measures.map((measure, j) => (
                            <option key={j} value={j}>
                              {measure.name} ({measure.grams} g)
                            </option>
                          ))}
                        </select>
                      )}
                      {editable && (
                        <RowMenu
                          label={'Ações de ' + name}
                          items={[
                            {
                              text: 'Adicionar substituição',
                              disabled: i.substitutions.length >= 4,
                              onSelect: () => setPicker({ meal: mi, item: ii }),
                            },
                            ...[-1, 1].map((step) => ({
                              text: step < 0 ? 'Mover para cima' : 'Mover para baixo',
                              disabled: step < 0 ? ii === 0 : ii === m.items.length - 1,
                              onSelect: () =>
                                patchMeal(mi, (x) => ({ ...x, items: moveItem(x.items, ii, ii + step) })),
                            })),
                            {
                              text: 'Remover alimento',
                              danger: true,
                              onSelect: () =>
                                patchMeal(mi, (x) => ({ ...x, items: x.items.filter((_, j) => ii !== j) })),
                            },
                          ]}
                        />
                      )}
                      {i.substitutions.length > 0 && (
                        <ul className="nw-swaps" aria-label={'Substituições de ' + name}>
                          {i.substitutions.map((a, j) => {
                            const swap = foods.get(a.foodId);
                            const swapName = swap?.name ?? 'Alimento indisponível';
                            return (
                              <li key={j}>
                                <div className="nw-food-name">
                                  <span>ou {swapName}</span>
                                  <p>{energy(swap, a.grams)}</p>
                                </div>
                                <span className="nw-grams">
                                  <Input
                                    aria-label={'Gramas da alternativa ' + swapName}
                                    type="number"
                                    step="any"
                                    min={0.001}
                                    value={a.grams}
                                    onChange={(e) =>
                                      patchItem(mi, ii, (x) => ({
                                        ...x,
                                        substitutions: x.substitutions.map((z, k) =>
                                          j === k ? { ...z, grams: Number(e.target.value) || 0 } : z,
                                        ),
                                      }))
                                    }
                                  />
                                  <span aria-hidden="true">g</span>
                                </span>
                                {editable && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    aria-label={'Retirar alternativa ' + swapName}
                                    onClick={() =>
                                      patchItem(mi, ii, (x) => ({
                                        ...x,
                                        substitutions: x.substitutions.filter((_, k) => j !== k),
                                      }))
                                    }
                                  >
                                    <X size={16} aria-hidden="true" />
                                  </Button>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                })}
                {!m.items.length && (
                  <p className="py-2 text-sm text-muted-foreground">Nenhum alimento nesta refeição.</p>
                )}
                {editable && (
                  <Button
                    size="sm"
                    variant="green"
                    className="mt-2 self-start"
                    onClick={() => setPicker({ meal: mi })}
                  >
                    <Plus size={16} />
                    Adicionar alimento
                  </Button>
                )}
              </div>
            </Card>
          ))}
          <Button
            variant="outline"
            disabled={draft.meals.length >= 12}
            onClick={() =>
              update((d) => ({
                ...d,
                reviewed: false,
                meals: [...d.meals, { name: 'Nova refeição', time: '', targetKcal: null, items: [] }],
              }))
            }
          >
            Nova refeição
          </Button>
          {picker && (
            <ClinicalDialog
              title={picker.item === undefined ? 'Selecionar alimento' : 'Selecionar substituição'}
              description="Busque no catálogo e adicione à refeição atual."
              variant="drawer"
              onClose={() => setPicker(null)}
            >
              <FoodSearch w={w} onPick={pick} />
            </ClinicalDialog>
          )}
        </fieldset>
        <div id="nw-review" className="flex min-w-0 flex-col gap-4 self-start">
          <Card tone="feature" className="gap-3">
            <CardTitle>Total do dia</CardTitle>
            <ClinicalHelp text="Os totais usam alimentos principais. Substituições e dados ausentes não entram como valores presumidos. As metas são definidas pelo profissional." />
            {summary ? (
              nutrientKeys.map((k) => (
                <div key={k} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-sm">
                    <span aria-hidden="true" className={'nw-swatch ' + tones[macroTone[k]]} />
                    {labels[k]}
                  </span>
                  <strong>
                    <TotalValue total={summary.totals[k]} />
                  </strong>
                </div>
              ))
            ) : (
              <p role="status" data-tone="warning">
                Revise as quantidades e os alimentos selecionados.
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              Substituições não entram no total principal. Valores parciais não representam o total completo.
            </p>
            {draft.targetKcal !== null && <p className="text-sm">Meta: {fmt(draft.targetKcal)} kcal</p>}
            <Coverage value={summary?.totals.kcal.value ?? null} target={draft.targetKcal} />
          </Card>
          {summary && (
            <Card className="gap-2">
              <CardTitle>Revisão clínica</CardTitle>
              {summary.restrictions.length > 0 && (
                <div
                  role="alert"
                  className="rounded-lg border border-destructive p-2 text-sm text-destructive"
                >
                  <strong>Restrições identificadas — publicação bloqueada</strong>
                  {summary.restrictions.map((x) => (
                    <p key={x}>{x}</p>
                  ))}
                </div>
              )}
              {labelCheck.length > 0 && (
                <div className="nw-label-check rounded-lg border p-2 text-sm">
                  <strong>Confira o rótulo antes de publicar</strong>
                  {labelCheck.map((x) => (
                    <p key={x}>{x}</p>
                  ))}
                </div>
              )}
              {summary.aversions.map((x) => (
                <p key={x} className="text-sm">
                  Preferência: {x}
                </p>
              ))}
              {summary.unknownAllergens.length > 0 && (
                <p className="text-sm">Alérgenos não informados: {summary.unknownAllergens.join(', ')}</p>
              )}
              {summary.targetWarnings.map((x) => (
                <p key={x} className="text-sm">
                  {x}
                </p>
              ))}
              <p className="text-xs text-muted-foreground">
                Busca de termos não substitui conferência de rótulos e avaliação profissional. Nenhum alimento
                é automaticamente declarado seguro.
              </p>
            </Card>
          )}
          {editable && (
            <Card className="gap-3">
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={draft.reviewed}
                  disabled={busy}
                  onChange={(e) =>
                    update((d) => ({
                      ...d,
                      reviewed: e.target.checked,
                      restrictions: split(d.restrictions.join(';')),
                      aversions: split(d.aversions.join(';')),
                    }))
                  }
                />
                Revisei alimentos, porções, substituições, restrições e recordatório.
              </label>
              {labelCheck.length > 0 && (
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" checked={labelsRead} onChange={(e) => setLabels(e.target.checked)} />
                  {labelCheck.length === 1
                    ? 'Conferi o rótulo do alimento listado em Revisão clínica.'
                    : 'Conferi o rótulo dos ' + labelCheck.length + ' itens listados em Revisão clínica.'}
                </label>
              )}
              {summary && (summary.incomplete || summary.unknownAllergens.length > 0) && (
                <label className="flex gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={incomplete}
                    onChange={(e) => setIncomplete(e.target.checked)}
                  />
                  Reconheço dados ausentes e revisei as fontes.
                </label>
              )}
              {summary && summary.targetWarnings.length > 0 && (
                <label className="flex gap-2 text-sm">
                  <input type="checkbox" checked={targets} onChange={(e) => setTargets(e.target.checked)} />
                  Revisei diferenças das metas.
                </label>
              )}
              {!current ||
              !draft.reviewed ||
              draft.unmapped.length > 0 ||
              summary?.restrictions.length ||
              (labelCheck.length > 0 && !labelsRead) ||
              ((summary?.incomplete || summary?.unknownAllergens.length) && !incomplete) ||
              (summary?.targetWarnings.length && !targets) ? (
                <p className="text-sm text-muted-foreground">
                  Para publicar, resolva as pendências e marque as confirmações de revisão.
                </p>
              ) : null}
              <Button
                disabled={
                  busy ||
                  !current ||
                  !draft.reviewed ||
                  (labelCheck.length > 0 && !labelsRead) ||
                  Boolean((summary?.incomplete || summary?.unknownAllergens.length) && !incomplete) ||
                  Boolean(summary?.targetWarnings.length && !targets) ||
                  draft.unmapped.length > 0 ||
                  Boolean(summary?.restrictions.length)
                }
                onClick={() => setPublishOpen(true)}
              >
                <ShieldCheck size={16} />
                Publicar versão
              </Button>
              {publishOpen && (
                <ClinicalDialog title="Revisar publicação" busy={busy} onClose={() => setPublishOpen(false)}>
                  <p>
                    Paciente: <strong>{patientName}</strong> · Plano: <strong>{draft.title}</strong> · versão{' '}
                    {detail.version}
                  </p>
                  <p>
                    A versão publicada ficará bloqueada para edição. Confirme somente após revisão clínica.
                  </p>
                  <AnamnesisNotes state={anamnesis} restrictions={draft.restrictions} />
                  {error && <p role="alert">{error}</p>}
                  <Button
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        const rev = dirty ? await save() : revision;
                        await api(path + '/publish', 'POST', {
                          revision: rev,
                          reviewed: true,
                          acceptIncomplete: incomplete,
                          acceptTargetConflict: targets,
                          acceptLabelCheck: labelsRead,
                        });
                        setPublishOpen(false);
                        await onRefresh(detail.id);
                        setNotice('Plano publicado.');
                      })
                    }
                  >
                    Confirmar publicação
                  </Button>
                </ClinicalDialog>
              )}
            </Card>
          )}
          {!editable && (
            <Card>
              <p className="text-sm">Versão preservada. Para alterar, crie nova versão.</p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
