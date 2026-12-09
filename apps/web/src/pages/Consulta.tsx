import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronLeft } from 'lucide-react';
import { etapasConsulta } from '../data/mock';

export function Consulta() {
  const [atual, setAtual] = useState(2);
  const etapa = etapasConsulta[atual];

  return (
    <>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <Link to="/" className="btn" aria-label="Voltar ao painel" style={{ width: 44, padding: 0 }}><ChevronLeft size={18} aria-hidden="true" /></Link>
          <div>
            <h1 style={{ fontSize: 24 }}>Carlos Mendes</h1>
            <p className="muted" style={{ fontSize: 14 }}>32 anos · Primeira consulta · Esportiva (corrida)</p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <span className="muted">Salvo automaticamente</span>
          <Link to="/plano" className="btn primario">Ir para o plano</Link>
        </div>
      </header>

      <nav className="etapas" aria-label="Etapas da consulta">
        {etapasConsulta.map((e, i) => {
          const ativa = i === atual;
          const status = ativa ? 'Você está aqui' : e.completa ? 'Completo' : e.pendente ? 'Pendente' : 'Não iniciado';
          return (
            <button key={e.nome} type="button" onClick={() => setAtual(i)} aria-current={ativa ? 'step' : undefined}
              className={`etapa${ativa ? ' ativa' : ''}${e.completa ? ' completa' : ''}`}>
              <span className="bola">{e.completa ? <Check size={14} aria-hidden="true" /> : i + 1}</span>
              <span style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 14, fontWeight: 600, color: '#15241B' }}>{e.nome}</span>
                <span style={{ fontSize: 12, color: ativa ? '#2F7D4F' : e.pendente ? '#B45309' : '#56685C' }}>{status}</span>
              </span>
            </button>
          );
        })}
      </nav>

      <div className="cols">
        <section className="card col-3" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <AnimatePresence mode="wait">
            <motion.div key={atual} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.18 }}
              style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div>
                <p className="muted">Etapa {atual + 1} de {etapasConsulta.length}</p>
                <h2 style={{ fontSize: 22, marginTop: 4 }}>{etapa.nome}</h2>
                <p className="muted" style={{ fontSize: 14, marginTop: 6 }}>{etapa.dica}</p>
              </div>
              <div className="campos">
                {etapa.campos.map(([label, valor]) => (
                  <label key={label} className="campo">
                    {label}
                    <input type="text" defaultValue={valor} placeholder="Preencher" />
                  </label>
                ))}
              </div>
            </motion.div>
          </AnimatePresence>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, paddingTop: 8, borderTop: '1px solid #EEF3EE' }}>
            <button type="button" className="btn" disabled={atual === 0} onClick={() => setAtual(atual - 1)}>Etapa anterior</button>
            <button type="button" className="btn primario" disabled={atual === etapasConsulta.length - 1} onClick={() => setAtual(atual + 1)}>Próxima etapa</button>
          </div>
        </section>

        <aside className="col-2" style={{ flexBasis: 280 }}>
          <div className="card">
            <h3 style={{ fontSize: 16, marginBottom: 12 }}>Resumo do paciente</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
              {[['Peso', '78,4 kg'], ['% Gordura', '17,8%'], ['GET', '2.850 kcal'], ['Objetivo', 'Performance']].map(([k, v]) => (
                <div key={k}><p className="muted">{k}</p><p style={{ fontSize: 18, fontWeight: 700, marginTop: 2 }}>{v}</p></div>
              ))}
            </div>
          </div>
          <div className="card" style={{ background: '#FFF8EB' }}>
            <h3 style={{ fontSize: 16, marginBottom: 8, color: '#7A4A06' }}>Pendências</h3>
            <p style={{ fontSize: 14, lineHeight: 1.5, color: '#6B4A12' }}>Exames bioquímicos sem preencher. Você pode seguir e voltar a esta etapa quando quiser.</p>
          </div>
        </aside>
      </div>
    </>
  );
}
