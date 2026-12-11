import { lazy, Suspense, useCallback, useId, useState } from 'react';
import type { AnatomyPoint } from '@/lib/anatomy-3d-geometry';
const Anatomy3D = lazy(() => import('./anatomy-3d').then((m) => ({ default: m.Anatomy3D })));
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  validFold,
  type AssessmentInput,
  type FoldSite,
} from '../../../../../packages/shared/src/assessment.ts';
import {
  foldGuide,
  foldProgress,
  fullViewport,
  pointViewport,
  viewLabels,
  type AnatomyView,
} from '@/lib/anatomy';

// Original vector surface anatomy. The drawings are deliberately schematic; no third-party art.
function Figure({
  sex,
  view,
  gradient,
}: {
  sex: AssessmentInput['sex'];
  view: AnatomyView;
  gradient: string;
}) {
  const female = sex === 'F',
    back = view === 'back';
  const stroke = '#72867b';
  const body = female
    ? 'M99 50 L99 62 Q85 64 69 72 Q57 80 51 98 L42 125 30 165 21 195 Q18 202 24 205 Q31 207 37 197 L52 172 63 140 72 113 Q79 138 81 153 Q82 169 69 195 Q62 212 68 238 L77 278 Q79 291 78 309 L81 350 78 365 Q66 372 71 379 L96 379 Q102 376 100 367 L100 346 104 306 107 275 110 237 113 275 116 306 120 346 120 367 Q118 376 124 379 L149 379 Q154 372 142 365 L139 350 142 309 Q141 291 143 278 L152 238 Q158 212 151 195 Q138 169 139 153 Q141 138 148 113 L157 140 168 172 183 197 Q189 207 196 205 Q202 202 199 195 L190 165 178 125 169 98 Q163 80 151 72 Q135 64 121 62 L121 50 Z'
    : 'M98 50 L98 62 Q83 64 67 71 Q51 76 47 93 L38 126 28 165 19 194 Q15 203 23 206 Q30 207 36 197 L51 171 62 140 70 111 Q76 138 80 156 Q84 173 76 192 Q70 210 75 238 L81 278 Q84 292 83 308 L86 350 82 365 Q69 372 74 379 L98 379 Q105 376 102 367 L103 346 107 306 108 273 110 238 112 273 113 306 117 346 118 367 Q115 376 122 379 L146 379 Q151 372 138 365 L134 350 137 308 Q136 292 139 278 L145 238 Q150 210 144 192 Q136 173 140 156 Q144 138 150 111 L158 140 169 171 184 197 Q190 207 197 206 Q205 203 201 194 L192 165 182 126 173 93 Q169 76 153 71 Q137 64 122 62 L122 50 Z';
  return (
    <g
      stroke={stroke}
      strokeWidth="1.2"
      strokeLinejoin="round"
      strokeLinecap="round"
      fill={'url(#' + gradient + ')'}
    >
      {view === 'side' ? (
        <>
          <path d="M112 11 Q138 12 138 37 Q138 50 124 57 L124 65 Q142 73 145 100 L143 129 Q140 151 145 174 Q156 193 149 221 L137 267 Q134 286 136 307 L132 350 134 365 Q139 374 132 379 H98 Q89 375 99 369 L110 363 109 345 111 306 110 282 99 244 Q88 217 91 197 L92 172 Q84 155 88 137 L86 112 Q80 95 88 79 L101 64 101 53 Q90 47 91 39 L83 35 92 29 Q93 13 112 11Z" />
          <path
            d={
              female
                ? 'M91 86 Q78 92 82 104 Q85 110 94 109 M94 146 Q101 161 95 178 M145 172 Q157 194 149 216'
                : 'M92 86 Q81 98 89 112 M96 141 Q103 158 96 177 M145 174 Q152 191 148 211'
            }
            fill="none"
          />
          <path
            d="M117 76 Q127 71 139 61 L163 37 Q170 29 174 20 L180 12 Q184 8 188 11 Q191 15 187 23 L180 40 Q177 47 169 55 L144 85 Q130 99 117 94 Q108 88 117 76Z"
            opacity=".94"
          />
          <path
            d="M100 26 L104 26 M97 43 Q103 45 107 42 M126 217 Q119 246 123 274 M118 291 Q125 297 132 293 M122 315 L118 351"
            fill="none"
            opacity=".65"
          />
        </>
      ) : (
        <>
          <path d="M91 27 Q91 11 110 8 Q129 11 129 27 L128 43 Q125 56 110 59 Q95 56 92 43 Z" />
          <path d="M91 30 Q84 28 87 39 L93 43 M129 30 Q136 28 133 39 L127 43" fill="none" />
          <path d={body} />
          {!back && (
            <g fill="none" opacity=".65">
              <path d="M98 29 Q102 27 106 30 M114 30 Q118 27 122 29 M110 33 L108 40 L112 40 M105 47 Q110 49 115 47 M99 66 L110 75 121 66" />
              <path
                d={
                  female
                    ? 'M73 93 Q83 89 96 99 Q106 111 101 123 Q88 130 78 120 M147 93 Q137 89 124 99 Q114 111 119 123 Q132 130 142 120'
                    : 'M73 85 Q88 81 106 94 L106 112 Q90 122 73 111 M147 85 Q132 81 114 94 L114 112 Q130 122 147 111'
                }
              />
              <path d="M110 121 L110 183 M85 146 Q97 151 104 149 M135 146 Q123 151 116 149 M108 164 Q110 168 112 164 M79 185 Q89 190 104 201 M141 185 Q131 190 116 201 M82 213 Q87 238 85 266 M138 213 Q133 238 135 266 M81 286 Q89 291 98 286 M139 286 Q131 291 122 286 M91 307 L93 347 M129 307 L127 347" />
            </g>
          )}
          {back && (
            <g fill="none" opacity=".73">
              <path d="M110 67 L110 189 M73 83 Q87 82 104 105 Q94 125 80 118 Q74 109 73 83 M147 83 Q133 82 116 105 Q126 125 140 118 Q146 109 147 83 M91 132 Q95 147 104 156 M129 132 Q125 147 116 156 M77 192 Q92 185 110 202 Q128 185 143 192 M110 202 L110 232 M79 237 Q87 259 91 278 M141 237 Q133 259 129 278 M83 305 Q91 316 91 347 M137 305 Q129 316 129 347" />
            </g>
          )}
          <g fill="none" opacity=".55">
            <path d="M55 101 Q47 115 47 135 M165 101 Q173 115 173 135 M46 149 L34 187 M174 149 L186 187 M25 194 L30 201 M195 194 L190 201 M84 368 L93 371 M136 368 L127 371" />
          </g>
        </>
      )}
    </g>
  );
}

export function AnatomyMap({
  sex,
  protocol,
  active,
  folds,
  onChange,
  waist,
  hip,
  onCircumference,
}: {
  sex: AssessmentInput['sex'];
  protocol: AssessmentInput['protocol'];
  active: FoldSite[];
  folds: Record<string, string>;
  onChange: (key: FoldSite, value: string) => void;
  waist: string;
  hip: string;
  onCircumference: (key: 'waist' | 'hip', value: string) => void;
}) {
  const uid = useId();
  const [selected, setSelected] = useState<FoldSite>(active[0]);
  const [view, setView] = useState<AnatomyView>(() => foldGuide(active[0], protocol, sex).view);
  const [zoom, setZoom] = useState(false);
  const [mode, setMode] = useState<'3d' | '2d'>('3d');
  const [failed, setFailed] = useState(false);
  const [circumference, setCircumference] = useState<'waist' | 'hip' | null>(null);
  const unavailable = useCallback(() => {
    setFailed(true);
    setMode('2d');
  }, []);
  const [zoom3d, setZoom3d] = useState(false);
  const point = foldGuide(selected, protocol, sex);
  const box = zoom ? pointViewport(point) : fullViewport;
  const progress = foldProgress(active, folds);
  const guides = active.map((key) => ({ key, ...foldGuide(key, protocol, sex) }));
  const visible = guides.filter((g) => g.view === view && (!zoom || g.key === selected));
  const marker = (g: (typeof guides)[number]) => {
    if (zoom) return { x: g.x + 15, y: g.y - 15 };
    if (g.key === 'abdomen') return { x: g.x + 18, y: g.y - 10 };
    if (g.key === 'suprailiac' && g.view === 'front') return { x: g.x - 22, y: g.y + 8 };
    if (g.key === 'chest') return { x: g.x - 18, y: g.y - 10 };
    if (g.key === 'triceps') return { x: g.x + 20, y: g.y };
    return { x: g.x + 16, y: g.y - 8 };
  };
  function choose(key: FoldSite, focus = false) {
    const guide = foldGuide(key, protocol, sex);
    setCircumference(null);
    setSelected(key);
    setView(guide.view);
    if (focus) document.getElementById(uid + '-' + key)?.focus();
  }
  function pick3d(key: AnatomyPoint) {
    if (key === 'waist' || key === 'hip') {
      setCircumference(key);
      document.getElementById(uid + '-' + key)?.focus();
    } else choose(key, true);
  }
  function changeView(next: AnatomyView) {
    setView(next);
    setZoom(false);
    const first = guides.find((g) => g.view === next);
    if (first && point.view !== next) setSelected(first.key);
  }
  return (
    <Card tone="inset" className="gap-4" data-testid="anatomy-map">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold">Dobras cutâneas</h3>
          <p className="text-sm text-muted-foreground">
            {sex === 'F' ? 'Modelo feminino' : 'Modelo masculino'} · lado direito de referência ·{' '}
            {protocol === 'durnin'
              ? 'Durnin–Womersley'
              : protocol === 'pollock7'
                ? 'Jackson–Pollock · 7 dobras'
                : 'Jackson–Pollock · 3 dobras'}
          </p>
        </div>
        <div className="min-w-36">
          <p className="text-sm font-semibold" role="status">
            {progress} de {active.length} medidas válidas
          </p>
          <progress
            className="nw-anatomy-progress w-full"
            aria-label="Progresso das dobras"
            value={progress}
            max={active.length}
          />
        </div>
      </div>
      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(240px,1fr)_minmax(250px,1fr)]">
        <div className="rounded-2xl border bg-card p-3">
          <div className="mb-3 flex flex-wrap gap-1" aria-label="Modo de visualização">
            <Button
              type="button"
              size="sm"
              variant={mode === '3d' ? 'default' : 'outline'}
              aria-pressed={mode === '3d'}
              disabled={failed}
              onClick={() => setMode('3d')}
            >
              Modelo 3D
            </Button>
            <Button
              type="button"
              size="sm"
              variant={mode === '2d' ? 'default' : 'outline'}
              aria-pressed={mode === '2d'}
              onClick={() => setMode('2d')}
            >
              Mapa 2D
            </Button>
          </div>
          {failed && (
            <p role="status" className="mb-2 text-xs text-muted-foreground">
              Visualização 3D indisponível neste dispositivo. O mapa 2D continua funcionando.
            </p>
          )}
          {mode === '3d' ? (
            <Suspense fallback={<p role="status">Preparando modelo 3D local…</p>}>
              <Anatomy3D
                sex={sex}
                protocol={protocol}
                selected={circumference ?? selected}
                zoom={zoom3d}
                values={{ ...folds, waist, hip }}
                onPick={pick3d}
                onZoom={() => setZoom3d((v) => !v)}
                onUnavailable={unavailable}
              />
            </Suspense>
          ) : (
            <>
              <nav aria-label="Vistas anatômicas" className="flex flex-wrap gap-1">
                {(['front', 'side', 'back'] as const).map((v) => (
                  <Button
                    key={v}
                    type="button"
                    size="sm"
                    variant={view === v ? 'default' : 'outline'}
                    aria-pressed={view === v}
                    onClick={() => changeView(v)}
                  >
                    {viewLabels[v]}{' '}
                    <span className="text-xs">{guides.filter((g) => g.view === v).length}</span>
                  </Button>
                ))}
              </nav>
              <div className="nw-anatomy-figure relative mx-auto mt-3 w-full max-w-[260px]">
                <svg
                  viewBox={box.x + ' ' + box.y + ' ' + box.width + ' ' + box.height}
                  role="img"
                  aria-label="Mapa anatômico esquemático de dobras cutâneas"
                  className="block w-full"
                >
                  <defs>
                    <linearGradient id={uid + '-skin'} x1="0" x2="1" y1="0" y2=".2">
                      <stop stopColor="#cbdcd0" />
                      <stop offset=".48" stopColor="#f4f7f1" />
                      <stop offset="1" stopColor="#a5b9aa" />
                    </linearGradient>
                  </defs>
                  <Figure sex={sex} view={view} gradient={uid + '-skin'} />
                  {visible.map((g) => (
                    <g key={'leader-' + g.key}>
                      <line
                        x1={g.x}
                        y1={g.y}
                        x2={marker(g).x}
                        y2={marker(g).y}
                        stroke="#51715d"
                        strokeWidth="1"
                        strokeDasharray="2 2"
                      />
                      <circle cx={g.x} cy={g.y} r="2.6" fill="#174f32" />
                    </g>
                  ))}
                  {visible.map((g) => (
                    <g key={g.key} transform={'translate(' + g.x + ' ' + g.y + ') rotate(' + g.angle + ')'}>
                      <line
                        x1="-13"
                        y1="0"
                        x2="13"
                        y2="0"
                        stroke="#174f32"
                        strokeWidth="2.8"
                        strokeLinecap="round"
                      />
                      <line x1="-13" y1="-3" x2="-13" y2="3" stroke="#174f32" strokeWidth="1.3" />
                      <line x1="13" y1="-3" x2="13" y2="3" stroke="#174f32" strokeWidth="1.3" />
                    </g>
                  ))}
                </svg>
                {visible.map((g) => (
                  <button
                    key={g.key}
                    type="button"
                    aria-label={'Ponto ' + g.label + ' no corpo'}
                    aria-pressed={selected === g.key}
                    title={g.label + ' · ' + g.orientation}
                    onClick={() => choose(g.key, true)}
                    data-filled={validFold(Number(folds[g.key]))}
                    className="nw-anatomy-pin"
                    style={{
                      left: ((marker(g).x - box.x) / box.width) * 100 + '%',
                      top: ((marker(g).y - box.y) / box.height) * 100 + '%',
                    }}
                  >
                    <span>{active.indexOf(g.key) + 1}</span>
                  </button>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  {viewLabels[view]} · {visible.length} {visible.length === 1 ? 'ponto' : 'pontos'}
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={point.view !== view}
                  aria-pressed={zoom}
                  onClick={() => setZoom((v) => !v)}
                >
                  {zoom ? 'Voltar à vista completa' : 'Ampliar região'}
                </Button>
              </div>
              {visible.length === 0 && (
                <p className="mt-2 text-sm text-muted-foreground">
                  Nenhuma dobra deste protocolo nesta vista.
                </p>
              )}
              <p className="mt-2 text-xs text-muted-foreground">
                Os traços mostram o eixo da dobra. Os números apontam para regiões aproximadas, não para
                marcos palpáveis validados.
              </p>
            </>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <div className="rounded-xl border border-primary/30 bg-card p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">
              Localização selecionada
            </p>
            <p className="mt-1 font-bold">
              {circumference
                ? circumference === 'waist'
                  ? 'Cintura · circunferência'
                  : 'Quadril · circunferência'
                : point.label + ' · ' + point.orientation}
            </p>
            <p className="mt-1 text-sm">
              {circumference
                ? 'Registre a circunferência observada em centímetros conforme a técnica adotada. O modelo indica somente a região aproximada.'
                : point.landmark}
            </p>
          </div>
          {guides.map((g, i) => {
            const value = folds[g.key] ?? '',
              valid = validFold(Number(value)),
              invalid = value !== '' && !valid;
            return (
              <div
                key={g.key}
                data-selected={selected === g.key}
                className="nw-anatomy-field grid grid-cols-[minmax(0,1fr)_88px] items-center gap-2 rounded-xl border bg-card p-2.5"
              >
                <div className="min-w-0">
                  <button
                    type="button"
                    className="flex min-h-8 w-full items-center gap-2 text-left font-semibold"
                    aria-label={'Preencher ' + g.label}
                    onClick={() => choose(g.key, true)}
                  >
                    <span className="nw-anatomy-number">{i + 1}</span>
                    <span>{g.label}</span>
                  </button>
                  <p className="pl-8 text-xs text-muted-foreground">
                    {g.orientation} · {viewLabels[g.view]} ·{' '}
                    {valid ? value + ' mm' : invalid ? 'Inválida' : 'Pendente'}
                  </p>
                </div>
                <div>
                  <label className="sr-only" htmlFor={uid + '-' + g.key}>
                    {g.label} (mm)
                  </label>
                  <Input
                    id={uid + '-' + g.key}
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    max="100"
                    step="any"
                    placeholder="mm"
                    value={value}
                    aria-invalid={invalid}
                    aria-describedby={invalid ? uid + '-error-' + g.key : undefined}
                    onFocus={() => choose(g.key)}
                    onChange={(e) => onChange(g.key, e.target.value)}
                  />
                  {invalid && (
                    <p id={uid + '-error-' + g.key} className="text-[10px] text-destructive">
                      0 &lt; mm ≤ 100
                    </p>
                  )}
                </div>
              </div>
            );
          })}
          <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Circunferências · cm
          </p>
          {(['waist', 'hip'] as const).map((key, i) => (
            <div
              key={key}
              className="nw-anatomy-field grid grid-cols-[minmax(0,1fr)_88px] items-center gap-2 rounded-xl border bg-card p-2.5"
              data-selected={circumference === key}
            >
              <label htmlFor={uid + '-' + key} className="flex items-center gap-2 text-sm font-semibold">
                <span className="nw-anatomy-number" aria-hidden="true">
                  {active.length + i + 1}
                </span>
                {key === 'waist' ? 'Cintura (cm)' : 'Quadril (cm)'}
              </label>
              <Input
                id={uid + '-' + key}
                type="number"
                step="any"
                min="0.01"
                max="300"
                value={key === 'waist' ? waist : hip}
                placeholder="cm"
                onFocus={() => setCircumference(key)}
                onChange={(e) => onCircumference(key, e.target.value)}
              />
            </div>
          ))}
        </div>
      </div>
      <details className="nw-help text-sm">
        <summary>Referências e técnica de medição</summary>
        <div className="mt-2 flex flex-col gap-2">
          <p>
            Utilize adipômetro calibrado, identifique os marcos por palpação e padronize o lado e a
            orientação. As medidas são registradas em milímetros; não reutilizamos automaticamente valores de
            outro protocolo ou sexo de referência.
          </p>
          <p>
            Jackson–Pollock: ACSM, Guidelines for Exercise Testing and Prescription, descrição padronizada das
            dobras;{' '}
            <a
              className="text-primary underline"
              href="https://pubhtml5.com/ylgr/pbcb/basic/101-150"
              target="_blank"
              rel="noreferrer"
            >
              Box 4.2
            </a>
            .
          </p>
          <p>
            Durnin–Womersley (1974),{' '}
            <a
              className="text-primary underline"
              href="https://pubmed.ncbi.nlm.nih.gov/4843734/"
              target="_blank"
              rel="noreferrer"
            >
              artigo original
            </a>
            ;{' '}
            <a
              className="text-primary underline"
              href="https://search.r-project.org/CRAN/refmans/bodycomp/html/Durnin.4sites.html"
              target="_blank"
              rel="noreferrer"
            >
              descrição dos pontos
            </a>
            .
          </p>
          <p>
            Modelo 3D de superfície derivado de MakeHuman (ativos CC0) e ilustração vetorial original. São
            referências aproximadas, sem certificação anatômica, e não substituem treinamento antropométrico.
          </p>
        </div>
      </details>
    </Card>
  );
}
