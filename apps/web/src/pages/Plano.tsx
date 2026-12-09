import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ClipboardList, FileDown, Plus, Undo2 } from 'lucide-react';
import { META_KCAL, refeicoesDoRecordatorio, type Refeicao } from '../data/mock';

const fmt = (n: number) => n.toLocaleString('pt-BR');
const kcalRefeicao = (r: Refeicao) => r.itens.reduce((s, i) => s + i.kcal, 0);

export function Plano() {
  const [refeicoes, setRefeicoes] = useState<Refeicao[]>([]);
  const total = refeicoes.reduce((s, r) => s + kcalRefeicao(r), 0);
  const cheio = refeicoes.length > 0;

  const macros = [
    { nome: 'Proteína', atual: cheio ? 142 : 0, meta: 141, cor: '#2F7D4F' },
    { nome: 'Carboidrato', atual: cheio ? 262 : 0, meta: 390, cor: '#C2410C' },
    { nome: 'Gordura', atual: cheio ? 68 : 0, meta: 80, cor: '#1D4ED8' },
  ];

  return (
    <>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <Link to="/consulta" className="btn" aria-label="Voltar à consulta" style={{ width: 44, padding: 0 }}><ChevronLeft size={18} aria-hidden="true" /></Link>
          <div>
            <h1 style={{ fontSize: 24 }}>Plano alimentar · Carlos Mendes</h1>
            <p className="muted" style={{ fontSize: 14 }}>Pré-prova · v1 · Meta {fmt(META_KCAL)} kcal (Mifflin-St Jeor)</p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn">Substituições</button>
          <button type="button" className="btn primario"><FileDown size={18} aria-hidden="true" />Gerar PDF</button>
        </div>
      </header>

      <div className="cols">
        <section className="col-3" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <AnimatePresence mode="wait">
            {!cheio ? (
              <motion.div key="vazio" className="card" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 0.98 }}
                style={{ border: '1px dashed #9CCBA8', padding: 36, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, textAlign: 'center' }}>
                <ClipboardList size={36} color="#2F7D4F" aria-hidden="true" />
                <h2 style={{ fontSize: 20 }}>Como você quer começar?</h2>
                <p style={{ fontSize: 15, color: '#56685C', maxWidth: 520, lineHeight: 1.5 }}>
                  Use o recordatório e as preferências da anamnese como base: as refeições vêm prontas, os alimentos recusados ficam de fora e você só ajusta as quantidades.
                </p>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
                  <button type="button" className="btn primario" onClick={() => setRefeicoes(refeicoesDoRecordatorio)}>Começar do recordatório</button>
                  <button type="button" className="btn">Usar um modelo</button>
                  <button type="button" className="btn">Plano em branco</button>
                </div>
              </motion.div>
            ) : (
              <motion.div key="cheio" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between', background: '#E4F2E8', borderRadius: 14, padding: '12px 16px', fontSize: 14, color: '#1F5C38' }}>
                  <span>Montado a partir do recordatório. Peixe e fígado removidos (preferência do paciente).</span>
                  <button type="button" className="btn" style={{ minHeight: 36, fontSize: 13 }} onClick={() => setRefeicoes([])}><Undo2 size={14} aria-hidden="true" />Desfazer</button>
                </div>
                {refeicoes.map((r, idx) => (
                  <motion.div key={r.nome} className="card" style={{ padding: '18px 20px' }}
                    initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: idx * 0.06 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
                      <h3 style={{ fontSize: 16 }}>{r.nome} <span style={{ fontWeight: 400, color: '#56685C', fontSize: 14 }}>· {r.hora}</span></h3>
                      <span style={{ fontSize: 14, fontWeight: 600 }}>{fmt(kcalRefeicao(r))} kcal</span>
                    </div>
                    {r.itens.map((i) => (
                      <div key={i.alimento} className="item">
                        <span style={{ flex: 1, minWidth: 0 }}>{i.alimento}</span>
                        <span style={{ color: '#56685C', width: 150 }}>{i.medida}</span>
                        <span style={{ width: 60, textAlign: 'right', fontWeight: 600 }}>{i.kcal}</span>
                      </div>
                    ))}
                    <button type="button" className="btn" style={{ marginTop: 8, borderStyle: 'dashed', color: '#2F7D4F', fontSize: 14 }}><Plus size={16} aria-hidden="true" />Adicionar alimento</button>
                  </motion.div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        <aside className="card col-2" style={{ flexBasis: 300, gap: 18 }}>
          <div>
            <p className="muted">Total do dia</p>
            <p style={{ fontSize: 32, fontWeight: 700, marginTop: 4 }}>{fmt(total)} <span style={{ fontSize: 16, fontWeight: 500, color: '#56685C' }}>/ {fmt(META_KCAL)} kcal</span></p>
            <div className="barra" style={{ height: 8, marginTop: 10 }}>
              <motion.div animate={{ width: `${Math.min(100, (total / META_KCAL) * 100)}%` }} style={{ background: '#2F7D4F' }} />
            </div>
          </div>
          {macros.map((m) => (
            <div key={m.nome}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                <span style={{ fontWeight: 600 }}>{m.nome}</span>
                <span style={{ color: '#56685C' }}>{m.atual} g / {m.meta} g</span>
              </div>
              <div className="barra" style={{ marginTop: 6 }}>
                <motion.div animate={{ width: `${Math.min(100, (m.atual / m.meta) * 100)}%` }} style={{ background: m.cor }} />
              </div>
            </div>
          ))}
          <div style={{ borderTop: '1px solid #EEF3EE', paddingTop: 16, fontSize: 14, lineHeight: 1.5, color: '#3F5146' }}>
            <p style={{ fontWeight: 600, color: '#15241B', marginBottom: 6 }}>Atenção</p>
            <p>{cheio ? `Faltam cerca de ${fmt(META_KCAL - total)} kcal, a maior parte em carboidrato. Sugestão: uma ceia e reforço no pós-treino.` : 'Comece o plano para ver o balanço do dia.'}</p>
          </div>
        </aside>
      </div>
    </>
  );
}
