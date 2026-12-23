import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { discardChanges, useDraftGuard } from '@/lib/journey';
import { X, Maximize2, ChevronUp, ChevronDown, Ellipsis } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function ClinicalDialog({
  title,
  description,
  onClose,
  children,
  variant = 'modal',
  busy = false,
  protect = false,
  dirty,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  variant?: 'modal' | 'drawer' | 'wide';
  busy?: boolean;
  protect?: boolean;
  dirty?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [edited, setEdited] = useState(false);
  const pending = dirty ?? (protect && edited);
  const warning = 'Há dados não salvos em “' + title + '”.';
  useDraftGuard(pending, warning, busy && (protect || dirty !== undefined));
  function close() {
    const dialog = ref.current;
    if (!dialog || busy || dialog.inert || (pending && !discardChanges(warning))) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onClose();
      return;
    }
    dialog.inert = true;
    const motion = dialog.animate(
      [
        { opacity: 1, transform: 'none' },
        { opacity: 0, transform: variant === 'drawer' ? 'translateX(16px)' : 'translateY(6px)' },
      ],
      { duration: 180, easing: 'ease-in', fill: 'forwards' },
    );
    motion.onfinish = () => {
      if (dialog.isConnected) onClose();
    };
  }
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      aria-describedby={description ? id + '-description' : undefined}
      className={cn('nw-dialog', variant === 'drawer' && 'nw-drawer', variant === 'wide' && 'nw-dialog-wide')}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.defaultPrevented || event.nativeEvent.isComposing) return;
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) close();
      }}
      onCancel={(event) => {
        event.stopPropagation();
        event.preventDefault();
        close();
      }}
    >
      <header className="nw-dialog-header">
        <div className="min-w-0">
          <h2 id={id} className="text-lg font-bold">
            {title}
          </h2>
          {description && (
            <p id={id + '-description'} className="text-sm text-muted-foreground">
              {description}
            </p>
          )}
        </div>
        <Button type="button" size="icon" variant="ghost" aria-label="Fechar" disabled={busy} onClick={close}>
          <X size={20} aria-hidden="true" />
        </Button>
      </header>
      <div className="nw-dialog-content" onChangeCapture={protect ? () => setEdited(true) : undefined}>
        {children}
      </div>
    </dialog>
  );
}

export function ClinicalPhoto({ src, alt, caption }: { src: string; alt: string; caption?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <figure className="min-w-0">
      <button
        type="button"
        aria-label={'Ampliar ' + alt}
        className="group relative inline-block max-w-full overflow-hidden rounded-xl border"
        onClick={() => setOpen(true)}
      >
        <img src={src} alt={alt} loading="lazy" className="max-h-40 max-w-full object-contain" />
        <span className="absolute right-2 top-2 rounded-lg bg-card p-1.5 text-foreground shadow-sm">
          <Maximize2 size={16} aria-hidden="true" />
        </span>
      </button>
      {caption && <figcaption className="text-sm text-muted-foreground">{caption}</figcaption>}
      {open && (
        <ClinicalDialog title={alt} onClose={() => setOpen(false)} variant="wide">
          <img src={src} alt={alt} className="mx-auto max-h-[70dvh] max-w-full rounded-xl object-contain" />
          {caption && <p className="mt-3 text-sm">{caption}</p>}
        </ClinicalDialog>
      )}
    </figure>
  );
}

export function Coverage({ value, target }: { value: number | null; target: number | null }) {
  if (value === null || target === null || !Number.isFinite(value) || !Number.isFinite(target) || target <= 0)
    return null;
  const percent = (value / target) * 100;
  return (
    <div className="flex flex-col gap-1">
      <progress
        className="nw-coverage"
        max={100}
        value={Math.min(100, Math.max(0, percent))}
        aria-label="Cobertura da meta"
      />
      <span className="text-xs text-muted-foreground">
        {percent.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% da meta
      </span>
    </div>
  );
}

export function WeightTrend({ points }: { points: { date: string; value: number }[] }) {
  if (points.length < 2)
    return (
      <p className="text-sm text-muted-foreground">
        Registre duas avaliações com peso para visualizar a evolução.
      </p>
    );
  const min = Math.min(...points.map((p) => p.value));
  const max = Math.max(...points.map((p) => p.value));
  const range = Math.max(max - min, 1);
  const x = (i: number) => 53 + (i * 275) / (points.length - 1);
  const kg = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  const y = (v: number) => 120 - ((v - min) * 90) / range;
  return (
    <figure className="rounded-xl border bg-card p-3">
      <figcaption className="mb-2 text-sm font-semibold">Evolução do peso registrado (kg)</figcaption>
      <svg viewBox="0 0 360 150" role="img" aria-label="Gráfico de evolução do peso; valores nos registros">
        {[30, 75, 120].map((n) => (
          <g key={n}>
            <line x1="52" y1={n} x2="335" y2={n} stroke="currentColor" opacity=".2" />
            <text x="46" y={n + 4} fontSize={11} textAnchor="end" fill="currentColor">
              {kg(min + ((120 - n) * range) / 90)}
            </text>
          </g>
        ))}
        <polyline
          points={points.map((p, i) => x(i) + ',' + y(p.value)).join(' ')}
          fill="none"
          stroke="var(--primary)"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        {points.map((p, i) => (
          <circle key={i} cx={x(i)} cy={y(p.value)} r="4" fill="var(--primary)">
            <title>
              {p.date}: {p.value} kg
            </title>
          </circle>
        ))}
      </svg>
      <p className="text-xs text-muted-foreground">
        Início {points[0].date.split('-').reverse().join('/')} · {kg(points[0].value)} kg — Último{' '}
        {points[points.length - 1].date.split('-').reverse().join('/')} ·{' '}
        {kg(points[points.length - 1].value)} kg
      </p>
    </figure>
  );
}
export function ClinicalHelp({ text }: { text: string }) {
  return (
    <details className="nw-help text-sm">
      <summary>Como usar esta área?</summary>
      <p className="mt-2 text-muted-foreground">{text}</p>
    </details>
  );
}

export function MoveButtons({
  index,
  length,
  name,
  disabled = false,
  onMove,
}: {
  index: number;
  length: number;
  name: string;
  disabled?: boolean;
  onMove: (from: number, to: number) => void;
}) {
  return (
    <div className="flex gap-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled || index === 0}
        aria-label={'Mover ' + name + ' para cima'}
        onClick={() => onMove(index, index - 1)}
      >
        <ChevronUp size={17} />
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled || index === length - 1}
        aria-label={'Mover ' + name + ' para baixo'}
        onClick={() => onMove(index, index + 1)}
      >
        <ChevronDown size={17} />
      </Button>
    </div>
  );
}

/** Ações secundárias de uma linha, sempre com texto, num botão só. */
export function RowMenu({
  label,
  items,
}: {
  label: string;
  items: { text: string; onSelect: () => void; disabled?: boolean; danger?: boolean }[];
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  return (
    <div
      ref={root}
      className="relative"
      onBlur={(event) => {
        if (event.relatedTarget && !root.current?.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return;
        event.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }}
    >
      <Button
        ref={trigger}
        type="button"
        size="icon"
        variant="ghost"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Ellipsis size={18} aria-hidden="true" />
      </Button>
      {open && (
        <ul className="nw-menu">
          {items.map((item) => (
            <li key={item.text}>
              <button
                type="button"
                disabled={item.disabled}
                data-danger={item.danger}
                onClick={() => {
                  setOpen(false);
                  trigger.current?.focus();
                  item.onSelect();
                }}
              >
                {item.text}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
