import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { Check, ChevronLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardFooter, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { etapasConsulta } from '@/data/demo';

export function DemoConsulta() {
  const reduced = useReducedMotion();
  const [atual, setAtual] = useState(2);
  const etapa = etapasConsulta[atual];
  const [rascunho, setRascunho] = useState(() =>
    etapasConsulta.map((e) => e.campos.map(([, valor]) => valor)),
  );
  const [alterado, setAlterado] = useState(false);
  const desktop = window.nutriwayDesktop;
  const [localStatus, setLocalStatus] = useState('');
  const [busy, setBusy] = useState(Boolean(desktop));
  useEffect(() => {
    if (!desktop) return;
    let live = true;
    desktop
      .load()
      .then((value) => {
        if (live && value) setRascunho(value);
      })
      .catch(() => {
        if (live) setLocalStatus('Falha ao abrir rascunho local.');
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [desktop]);
  async function localAction(action: 'save' | 'backup' | 'restore') {
    if (!desktop || busy) return;
    if (
      action === 'restore' &&
      !window.confirm('Restaurar o backup de demonstração? O rascunho atual será substituído.')
    )
      return;
    setBusy(true);
    try {
      if (action === 'save') {
        await desktop.save(rascunho);
        setAlterado(false);
        setLocalStatus('Rascunho salvo no SQLite.');
      } else if (action === 'backup') {
        await desktop.backup();
        setLocalStatus('Backup local do último rascunho salvo criado.');
      } else {
        const value = await desktop.restore();
        setRascunho(value ?? etapasConsulta.map((e) => e.campos.map(([, v]) => v)));
        setAlterado(false);
        setLocalStatus('Backup restaurado.');
      }
    } catch {
      setLocalStatus('Não foi possível concluir a operação local.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <Button asChild variant="outline" size="icon">
            <Link to="/demo" aria-label="Voltar ao painel de demonstração">
              <ChevronLeft aria-hidden="true" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold">Carlos Mendes</h1>
            <p className="text-sm text-muted-foreground">32 anos · Primeira consulta · Esportiva (corrida)</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-[13px] text-muted-foreground">
            {alterado ? 'Rascunho em memória' : 'Exemplo · sem salvamento'}
          </span>
          <Button asChild>
            <Link to="/demo/plano">Ir para o plano</Link>
          </Button>
        </div>
      </header>

      {desktop && (
        <section
          aria-label="Persistência da demonstração"
          className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3"
        >
          <Button disabled={busy} onClick={() => void localAction('save')}>
            Salvar rascunho local
          </Button>
          <Button disabled={busy} variant="outline" onClick={() => void localAction('backup')}>
            Criar backup local
          </Button>
          <Button disabled={busy} variant="outline" onClick={() => void localAction('restore')}>
            Restaurar backup
          </Button>
          <p role="status" className="text-sm">
            {localStatus || 'Somente dados fictícios. Backup do último rascunho salvo.'}
          </p>
        </section>
      )}
      <nav aria-label="Etapas da consulta" className="flex flex-wrap gap-2 rounded-[18px] bg-card p-2.5">
        {etapasConsulta.map((e, i) => {
          const ativa = i === atual;
          const rotulo = ativa
            ? 'Você está aqui'
            : e.completa
              ? 'Exemplo preenchido'
              : e.pendente
                ? 'Pendente'
                : 'Não iniciado';
          return (
            <button
              key={e.nome}
              type="button"
              onClick={() => setAtual(i)}
              aria-current={ativa ? 'step' : undefined}
              className={cn(
                'flex min-h-[52px] flex-[1_1_150px] items-center gap-2.5 rounded-xl border border-transparent px-3 py-2 text-left transition-colors hover:bg-accent',
                ativa && 'border-[#9CCBA8] bg-secondary hover:bg-secondary',
              )}
            >
              <span
                className={cn(
                  'flex size-[26px] shrink-0 items-center justify-center rounded-full bg-[#EEF1EE] text-[13px] font-bold text-[#3F5146]',
                  e.completa && 'bg-primary text-primary-foreground',
                  ativa && 'bg-card text-primary',
                )}
              >
                {e.completa ? <Check className="size-3.5" aria-hidden="true" /> : i + 1}
              </span>
              <span className="flex flex-col">
                <span className="text-sm font-semibold">{e.nome}</span>
                <span
                  className={cn(
                    'text-xs text-muted-foreground',
                    ativa && 'text-secondary-foreground',
                    !ativa && e.pendente && 'text-[#B45309]',
                  )}
                >
                  {rotulo}
                </span>
              </span>
            </button>
          );
        })}
      </nav>

      <div className="flex flex-wrap items-start gap-[22px]">
        <Card className="min-w-0 flex-[3_1_520px] gap-5 p-4 sm:p-7">
          <motion.div
            key={atual}
            initial={reduced ? false : { opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.18 }}
            className="flex flex-col gap-5"
          >
            <div>
              <p className="text-[13px] text-muted-foreground">
                Etapa {atual + 1} de {etapasConsulta.length}
              </p>
              <CardTitle className="mt-1 text-[22px]">{etapa.nome}</CardTitle>
              <p className="mt-1.5 text-sm text-muted-foreground">{etapa.dica}</p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {etapa.campos.map(([label], index) => (
                <Label key={label} htmlFor={`consulta-${atual}-${index}`}>
                  {label}
                  <Input
                    disabled={busy}
                    id={`consulta-${atual}-${index}`}
                    value={rascunho[atual][index]}
                    inputMode={
                      /\(kg\)|\(cm\)|\(mm\)|\(mg\/dL\)|\(ng\/mL\)|\(g\/dL\)|\(kcal\)|\(g\/kg\)/.test(label)
                        ? 'decimal'
                        : 'text'
                    }
                    onChange={(e) => {
                      const v = e.currentTarget.value;
                      setAlterado(true);
                      setRascunho((old) =>
                        old.map((row, i) =>
                          i === atual ? row.map((value, j) => (j === index ? v : value)) : row,
                        ),
                      );
                    }}
                    placeholder="Preencher"
                  />
                </Label>
              ))}
            </div>
          </motion.div>
          <CardFooter className="justify-between border-t border-[#EEF3EE] pt-4">
            <Button variant="outline" disabled={atual === 0} onClick={() => setAtual(atual - 1)}>
              Etapa anterior
            </Button>
            <Button disabled={atual === etapasConsulta.length - 1} onClick={() => setAtual(atual + 1)}>
              Próxima etapa
            </Button>
          </CardFooter>
        </Card>

        <aside className="flex min-w-0 flex-[1_1_280px] flex-col gap-4">
          <Card className="gap-3">
            <CardTitle className="text-base">Resumo do paciente</CardTitle>
            <div className="grid grid-cols-2 gap-3">
              {[
                ['Peso', rascunho[2][0] ? rascunho[2][0] + ' kg' : 'Não informado'],
                ['% Gordura', 'Não calculado'],
                ['GET', 'Não calculado'],
                ['Objetivo', 'Performance'],
              ].map(([k, v]) => (
                <div key={k}>
                  <p className="text-[13px] text-muted-foreground">{k}</p>
                  <p className="mt-0.5 text-lg font-bold">{v}</p>
                </div>
              ))}
            </div>
          </Card>
          <Card className="gap-2 bg-[#FFF8EB]">
            <CardTitle className="text-base text-[#7A4A06]">Pendências</CardTitle>
            <p className="text-sm leading-relaxed text-[#6B4A12]">
              Este é um fluxo demonstrativo. As alterações permanecem ao trocar de etapa. No desktop, o botão
              de salvar grava somente o rascunho fictício local, não um prontuário. Exames são opcionais.
            </p>
          </Card>
        </aside>
      </div>
    </>
  );
}
