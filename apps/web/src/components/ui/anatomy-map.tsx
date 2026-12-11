import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

const locations: Record<string, { x: number; y: number; n: number }> = {
  chest: { x: 76, y: 87, n: 1 },
  midaxillary: { x: 194, y: 107, n: 2 },
  triceps: { x: 318, y: 115, n: 3 },
  subscapular: { x: 283, y: 100, n: 4 },
  abdomen: { x: 69, y: 130, n: 5 },
  suprailiac: { x: 93, y: 143, n: 6 },
  thigh: { x: 82, y: 190, n: 7 },
  biceps: { x: 111, y: 111, n: 8 },
};

function Body({ x, back = false }: { x: number; back?: boolean }) {
  return (
    <g
      transform={'translate(' + x + ' 0)'}
      fill="#e5eee7"
      stroke="#799083"
      strokeWidth="1.5"
      strokeLinejoin="round"
    >
      <ellipse cx="0" cy="27" rx="15" ry="20" />
      <path d="M-9 45 L-10 54 Q-23 55 -32 65 L-41 93 -49 133 -55 151 Q-55 160 -49 160 L-41 151 -30 118 -23 90 -20 128 -26 155 -20 205 -14 239 -15 260 -23 269 Q-25 274 -15 274 L-2 271 0 202 2 271 15 274 Q25 274 23 269 L15 260 14 239 20 205 26 155 20 128 23 90 30 118 41 151 49 160 Q55 160 55 151 L49 133 41 93 32 65 Q23 55 10 54 L9 45" />
      <path
        d={
          back
            ? 'M0 55 L0 151 M-21 76 Q-13 95 -4 95 M21 76 Q13 95 4 95 M-20 156 Q-10 166 0 161 Q10 166 20 156'
            : 'M-23 80 Q-12 92 -2 87 M23 80 Q12 92 2 87 M0 93 L0 146 M-20 146 Q0 153 20 146 M-16 209 L-5 209 M5 209 L16 209'
        }
        fill="none"
        opacity=".65"
      />
    </g>
  );
}

export function AnatomyMap({
  sites,
  active,
  folds,
  onChoose,
}: {
  sites: Record<string, string>;
  active: string[];
  folds: Record<string, string>;
  onChoose: (key: string) => void;
}) {
  return (
    <Card tone="inset" className="gap-3">
      <h3 className="font-semibold">Mapa anatômico do protocolo</h3>
      <p className="text-sm text-muted-foreground">
        Selecione um ponto na legenda para preencher a medida. As posições são esquemáticas; siga a técnica
        padronizada do protocolo selecionado.
      </p>
      <svg
        viewBox="0 0 360 300"
        role="img"
        aria-label="Mapa anatômico esquemático de dobras cutâneas"
        className="mx-auto w-full max-w-lg"
      >
        <Body x={67} />
        <Body x={293} back />
        <g transform="translate(180 0)" fill="#e5eee7" stroke="#799083" strokeWidth="1.5">
          <ellipse cx="0" cy="27" rx="14" ry="19" />
          <path d="M-7 46 L-8 56 Q-18 62 -17 82 L-14 126 -20 151 -14 202 -9 250 -17 272 6 273 7 251 11 202 19 157 10 130 13 88 Q17 64 7 56 L7 46" />
          <path d="M-4 64 Q6 67 8 86 L14 116 16 151 10 158 5 151 2 118 -7 85 Q-10 69 -4 64Z" />
        </g>
        <g fill="#4b6052" fontSize="11" textAnchor="middle">
          <text x="67" y="293">
            Anterior
          </text>
          <text x="180" y="293">
            Lateral
          </text>
          <text x="293" y="293">
            Posterior
          </text>
        </g>
        {active.map((key) => {
          const point = locations[key];
          if (!point) return null;
          const filled = folds[key] !== undefined && folds[key] !== '';
          return (
            <g key={key}>
              <circle
                cx={point.x}
                cy={point.y}
                r="9"
                fill={filled ? '#2f7d4f' : '#ffffff'}
                stroke="#24643e"
                strokeWidth="2"
              />
              <text
                x={point.x}
                y={point.y + 3.5}
                textAnchor="middle"
                fontSize="10"
                fontWeight="bold"
                fill={filled ? '#ffffff' : '#24643e'}
              >
                {point.n}
              </text>
              <title>{sites[key]}</title>
            </g>
          );
        })}
      </svg>
      <div className="grid gap-2 sm:grid-cols-2">
        {active.map((key) => (
          <Button
            key={key}
            type="button"
            variant="outline"
            aria-label={'Preencher ' + sites[key]}
            className="h-auto min-h-10 justify-start whitespace-normal text-left"
            onClick={() => onChoose(key)}
          >
            <span className="font-semibold">
              {locations[key]?.n}. {sites[key]}
            </span>
            <span className="ml-auto text-xs">{folds[key] ? folds[key] + ' mm' : 'Pendente'}</span>
          </Button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Ilustração vetorial original incorporada ao aplicativo; funciona sem internet. Não substitui material
        técnico de antropometria.
      </p>
    </Card>
  );
}
