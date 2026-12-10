import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { X, Maximize2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function ClinicalDialog({
  title,
  description,
  onClose,
  children,
  variant = 'modal',
  busy = false,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  variant?: 'modal' | 'drawer' | 'wide';
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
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
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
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
        <Button type="button" size="icon" variant="ghost" aria-label="Fechar" disabled={busy} onClick={onClose}>
          <X size={20} aria-hidden="true" />
        </Button>
      </header>
      <div className="nw-dialog-content">{children}</div>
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
      <progress className="nw-coverage" max={100} value={Math.min(100, Math.max(0, percent))} aria-label="Cobertura da meta" />
      <span className="text-xs text-muted-foreground">
        {percent.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% da meta
      </span>
    </div>
  );
}
