import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { ChevronLeft, ClipboardList, FileDown, Plus, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { itemEnergy, energyMessage } from '../../../../packages/shared/src/preview';
import { Progress } from '@/components/ui/progress';
import { META_KCAL, refeicoesDoRecordatorio, type Refeicao } from '@/data/demo';

const fmt = (n: number) => n.toLocaleString('pt-BR');
const kcalRefeicao = (r: Refeicao) => r.itens.reduce((s, i) => s + itemEnergy(i), 0);

export function DemoPlano() {
  const reduced = useReducedMotion();
  const [refeicoes, setRefeicoes] = useState<Refeicao[]>([]);
  const total = refeicoes.reduce((s, r) => s + kcalRefeicao(r), 0);
  const cheio = refeicoes.length > 0;
  const [origem, setOrigem] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<Record<number, string>>({});
  const catalog = refeicoesDoRecordatorio.flatMap((r) => r.itens);
  function start(kind: string) {
    setOrigem(kind);
    setNotice('');
    setRefeicoes(
      refeicoesDoRecordatorio.map((r) => ({
        ...r,
        itens: kind === 'Em branco' ? [] : r.itens.map((i) => ({ ...i, porcoes: 1 })),
      })),
    );
  }
  function changePortion(r: number, i: number, q: number) {
    if (!Number.isFinite(q) || q <= 0) return;
    setRefeicoes((old) =>
      old.map((row, ri) =>
        ri === r
          ? { ...row, itens: row.itens.map((item, ii) => (ii === i ? { ...item, porcoes: q } : item)) }
          : row,
      ),
    );
  }
  function add(r: number) {
    const food = catalog[Number(selected[r] ?? '0')];
    if (!food) return;
    setRefeicoes((old) =>
      old.map((row, ri) => (ri === r ? { ...row, itens: [...row.itens, { ...food, porcoes: 1 }] } : row)),
    );
  }
  function remove(r: number, i: number) {
    setRefeicoes((old) =>
      old.map((row, ri) => (ri === r ? { ...row, itens: row.itens.filter((_, ii) => ii !== i) } : row)),
    );
  }

  const macros = ['Proteína', 'Carboidrato', 'Gordura'];

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <Button asChild variant="outline" size="icon">
            <Link to="/demo/consulta" aria-label="Voltar à consulta">
              <ChevronLeft aria-hidden="true" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold">Plano alimentar · Carlos Mendes</h1>
            <p className="text-sm text-muted-foreground">
              Pré-prova · v1 · Meta ilustrativa: {fmt(META_KCAL)} kcal
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Button
            variant="outline"
            onClick={() =>
              setNotice(
                'Substituições clínicas serão implementadas no P6; use a edição demonstrativa abaixo.',
              )
            }
          >
            Substituições
          </Button>
          <Button
            onClick={() => setNotice('PDF clínico indisponível nesta fase. Nenhum documento foi gerado.')}
          >
            <FileDown aria-hidden="true" />
            Gerar PDF
          </Button>
        </div>
      </header>

      {notice && (
        <p role="status" className="rounded-xl border bg-card p-3 text-sm">
          {notice}
        </p>
      )}
      <div className="flex flex-wrap items-start gap-[22px]">
        <section className="flex min-w-0 flex-[3_1_560px] flex-col gap-3.5">
          {!cheio ? (
            <motion.div key="vazio" initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }}>
              <Card className="items-center border border-dashed border-[#9CCBA8] p-4 text-center sm:p-9">
                <ClipboardList className="size-9 text-primary" aria-hidden="true" />
                <CardTitle className="text-xl">Como você quer começar?</CardTitle>
                <p className="max-w-[520px] text-[15px] leading-relaxed text-muted-foreground">
                  Experimente um exemplo revisado de recordatório, um modelo ou um plano vazio. O vínculo com
                  a anamnese real será implementado no núcleo clínico.
                </p>
                <div className="flex flex-wrap justify-center gap-2.5">
                  <Button size="lg" onClick={() => start('Recordatório de exemplo')}>
                    Começar do recordatório
                  </Button>
                  <Button size="lg" variant="outline" onClick={() => start('Modelo demonstrativo')}>
                    Usar um modelo
                  </Button>
                  <Button size="lg" variant="outline" onClick={() => start('Em branco')}>
                    Plano em branco
                  </Button>
                </div>
              </Card>
            </motion.div>
          ) : (
            <motion.div
              key="cheio"
              initial={reduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex flex-col gap-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-[14px] bg-secondary px-4 py-3 text-sm text-secondary-foreground">
                <span>{origem} · dados fictícios, sem prescrição clínica.</span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (window.confirm('Descartar este plano demonstrativo?')) setRefeicoes([]);
                  }}
                >
                  <Undo2 aria-hidden="true" />
                  Desfazer
                </Button>
              </div>
              {refeicoes.map((r, idx) => (
                <motion.div
                  key={r.nome}
                  initial={reduced ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.06 }}
                >
                  <Card className="gap-2 rounded-[18px] px-5 py-[18px]">
                    <CardHeader className="items-baseline">
                      <CardTitle className="text-base">
                        {r.nome} <span className="text-sm font-normal text-muted-foreground">· {r.hora}</span>
                      </CardTitle>
                      <span className="text-sm font-semibold">{fmt(kcalRefeicao(r))} kcal</span>
                    </CardHeader>
                    <ul>
                      {r.itens.map((i, itemIndex) => (
                        <li
                          key={`${i.alimento}-${itemIndex}`}
                          className="flex flex-wrap items-center gap-3 border-t border-[#F0F4F2] py-2.5 text-sm"
                        >
                          <span className="min-w-0 flex-1">{i.alimento}</span>
                          <span className="text-muted-foreground">{i.medida}</span>
                          <label className="flex items-center gap-1 text-xs">
                            Porções
                            <input
                              type="number"
                              min="0.25"
                              step="0.25"
                              value={i.porcoes ?? 1}
                              aria-label={`Porções de ${i.alimento}`}
                              onChange={(e) => changePortion(idx, itemIndex, e.target.valueAsNumber)}
                              className="w-20 rounded-lg border p-2"
                            />
                          </label>
                          <span className="w-[65px] text-right font-semibold">
                            {fmt(Math.round(itemEnergy(i)))} kcal
                          </span>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => remove(idx, itemIndex)}
                            aria-label={`Remover ${i.alimento}`}
                          >
                            Remover
                          </Button>
                        </li>
                      ))}
                    </ul>
                    <div className="flex flex-wrap gap-2">
                      <select
                        aria-label={`Alimento para ${r.nome}`}
                        value={selected[idx] ?? '0'}
                        onChange={(e) => setSelected((old) => ({ ...old, [idx]: e.target.value }))}
                        className="min-w-0 max-w-full rounded-lg border bg-card p-2 text-sm"
                      >
                        {catalog.map((food, j) => (
                          <option key={j} value={j}>
                            {food.alimento}
                          </option>
                        ))}
                      </select>
                      <Button
                        variant="outline"
                        size="sm"
                        className="self-start border-dashed text-primary"
                        onClick={() => add(idx)}
                      >
                        <Plus aria-hidden="true" />
                        Adicionar alimento
                      </Button>
                    </div>
                  </Card>
                </motion.div>
              ))}
            </motion.div>
          )}
        </section>

        <Card className="min-w-0 flex-[1_1_300px] gap-[18px] lg:sticky lg:top-4">
          <div>
            <p className="text-[13px] text-muted-foreground">Total do dia</p>
            <p className="mt-1 text-[32px] font-bold">
              {fmt(Math.round(total))}{' '}
              <span className="text-base font-medium text-muted-foreground">/ {fmt(META_KCAL)} kcal</span>
            </p>
            <Progress className="mt-2.5 h-2" value={(total / META_KCAL) * 100} aria-label="Calorias do dia" />
          </div>
          {macros.map((m) => (
            <div key={m}>
              <div className="flex justify-between text-sm">
                <span className="font-semibold">{m}</span>
                <span className="text-muted-foreground">Não disponível</span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Composição nutricional não cadastrada neste exemplo.
              </p>
            </div>
          ))}
          <div className="border-t border-[#EEF3EE] pt-4 text-sm leading-relaxed text-[#3F5146]">
            <p className="mb-1.5 font-semibold text-foreground">Atenção</p>
            <p>{cheio ? energyMessage(total, META_KCAL) : 'Comece o plano para ver o balanço do dia.'}</p>
          </div>
        </Card>
      </div>
    </>
  );
}
