import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ClipboardList, FileDown, Plus, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { META_KCAL, refeicoesDoRecordatorio, type Refeicao } from '@/data/mock';

const fmt = (n: number) => n.toLocaleString('pt-BR');
const kcalRefeicao = (r: Refeicao) => r.itens.reduce((s, i) => s + i.kcal, 0);

export function Plano() {
  const [refeicoes, setRefeicoes] = useState<Refeicao[]>([]);
  const total = refeicoes.reduce((s, r) => s + kcalRefeicao(r), 0);
  const cheio = refeicoes.length > 0;

  const macros = [
    { nome: 'Proteína', atual: cheio ? 142 : 0, meta: 141, cor: 'bg-primary' },
    { nome: 'Carboidrato', atual: cheio ? 262 : 0, meta: 390, cor: 'bg-[#C2410C]' },
    { nome: 'Gordura', atual: cheio ? 68 : 0, meta: 80, cor: 'bg-[#1D4ED8]' },
  ];

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button asChild variant="outline" size="icon"><Link to="/consulta" aria-label="Voltar à consulta"><ChevronLeft aria-hidden="true" /></Link></Button>
          <div>
            <h1 className="text-2xl font-bold">Plano alimentar · Carlos Mendes</h1>
            <p className="text-sm text-muted-foreground">Pré-prova · v1 · Meta {fmt(META_KCAL)} kcal (Mifflin-St Jeor)</p>
          </div>
        </div>
        <div className="flex gap-2.5">
          <Button variant="outline">Substituições</Button>
          <Button><FileDown aria-hidden="true" />Gerar PDF</Button>
        </div>
      </header>

      <div className="flex flex-wrap items-start gap-[22px]">
        <section className="flex min-w-0 flex-[3_1_560px] flex-col gap-3.5">
          <AnimatePresence mode="wait">
            {!cheio ? (
              <motion.div key="vazio" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 0.98 }}>
                <Card className="items-center border border-dashed border-[#9CCBA8] p-9 text-center">
                  <ClipboardList className="size-9 text-primary" aria-hidden="true" />
                  <CardTitle className="text-xl">Como você quer começar?</CardTitle>
                  <p className="max-w-[520px] text-[15px] leading-relaxed text-muted-foreground">
                    Use o recordatório e as preferências da anamnese como base: as refeições vêm prontas, os alimentos recusados ficam de fora e você só ajusta as quantidades.
                  </p>
                  <div className="flex flex-wrap justify-center gap-2.5">
                    <Button size="lg" onClick={() => setRefeicoes(refeicoesDoRecordatorio)}>Começar do recordatório</Button>
                    <Button size="lg" variant="outline">Usar um modelo</Button>
                    <Button size="lg" variant="outline">Plano em branco</Button>
                  </div>
                </Card>
              </motion.div>
            ) : (
              <motion.div key="cheio" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col gap-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-[14px] bg-secondary px-4 py-3 text-sm text-secondary-foreground">
                  <span>Montado a partir do recordatório. Peixe e fígado removidos (preferência do paciente).</span>
                  <Button variant="outline" size="sm" onClick={() => setRefeicoes([])}><Undo2 aria-hidden="true" />Desfazer</Button>
                </div>
                {refeicoes.map((r, idx) => (
                  <motion.div key={r.nome} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: idx * 0.06 }}>
                    <Card className="gap-2 rounded-[18px] px-5 py-[18px]">
                      <CardHeader className="items-baseline">
                        <CardTitle className="text-base">{r.nome} <span className="text-sm font-normal text-muted-foreground">· {r.hora}</span></CardTitle>
                        <span className="text-sm font-semibold">{fmt(kcalRefeicao(r))} kcal</span>
                      </CardHeader>
                      <ul>
                        {r.itens.map((i) => (
                          <li key={i.alimento} className="flex items-center gap-3 border-t border-[#F0F4F2] py-2.5 text-sm">
                            <span className="min-w-0 flex-1">{i.alimento}</span>
                            <span className="w-[150px] text-muted-foreground">{i.medida}</span>
                            <span className="w-[60px] text-right font-semibold">{i.kcal}</span>
                          </li>
                        ))}
                      </ul>
                      <Button variant="outline" size="sm" className="self-start border-dashed text-primary"><Plus aria-hidden="true" />Adicionar alimento</Button>
                    </Card>
                  </motion.div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        <Card className="min-w-0 flex-[1_1_300px] gap-[18px]">
          <div>
            <p className="text-[13px] text-muted-foreground">Total do dia</p>
            <p className="mt-1 text-[32px] font-bold">{fmt(total)} <span className="text-base font-medium text-muted-foreground">/ {fmt(META_KCAL)} kcal</span></p>
            <Progress className="mt-2.5 h-2" value={(total / META_KCAL) * 100} aria-label="Calorias do dia" />
          </div>
          {macros.map((m) => (
            <div key={m.nome}>
              <div className="flex justify-between text-sm">
                <span className="font-semibold">{m.nome}</span>
                <span className="text-muted-foreground">{m.atual} g / {m.meta} g</span>
              </div>
              <Progress className="mt-1.5" value={(m.atual / m.meta) * 100} indicatorClassName={m.cor} aria-label={m.nome} />
            </div>
          ))}
          <div className="border-t border-[#EEF3EE] pt-4 text-sm leading-relaxed text-[#3F5146]">
            <p className="mb-1.5 font-semibold text-foreground">Atenção</p>
            <p>{cheio ? `Faltam cerca de ${fmt(META_KCAL - total)} kcal, a maior parte em carboidrato. Sugestão: uma ceia e reforço no pós-treino.` : 'Comece o plano para ver o balanço do dia.'}</p>
          </div>
        </Card>
      </div>
    </>
  );
}
