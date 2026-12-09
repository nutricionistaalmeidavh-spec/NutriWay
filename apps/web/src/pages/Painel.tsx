import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { CalendarDays, Clock, Heart, Play, Plus, TrendingDown, Utensils } from 'lucide-react';
import { agendaHoje, planosPendentes, type StatusConsulta } from '../data/mock';

const statusVisual: Record<StatusConsulta, { label: string; bg: string; fg: string }> = {
  feita: { label: 'Concluída', bg: '#EEF1EE', fg: '#56685C' },
  proxima: { label: 'Próxima', bg: '#2F7D4F', fg: '#FFFFFF' },
  confirmada: { label: 'Confirmada', bg: '#E4F2E8', fg: '#1F5C38' },
  pendente: { label: 'A confirmar', bg: '#FFF1DC', fg: '#8A4B06' },
};

const avatares = [['#DCEBFF', '#1E4E8C'], ['#FDE7C8', '#9A5B0B'], ['#F6DDE8', '#8C2453'], ['#E4F2E8', '#1F5C38'], ['#E9E3FA', '#4B3191'], ['#DDF1F3', '#165A62']];
const iniciais = (nome: string) => nome.split(' ').map((p) => p[0]).slice(0, 2).join('');

const lista = { hidden: {}, show: { transition: { staggerChildren: 0.05 } } };
const itemAnim = { hidden: { opacity: 0, x: -6 }, show: { opacity: 1, x: 0 } };

function Anel({ progresso }: { progresso: number }) {
  const C = 2 * Math.PI * 16;
  const cor = progresso >= 0.85 ? '#2F7D4F' : progresso >= 0.5 ? '#4CAF6E' : '#E8A33D';
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="16" fill="none" stroke="#E1E9E2" strokeWidth="5" />
      <motion.circle
        cx="20" cy="20" r="16" fill="none" stroke={cor} strokeWidth="5" strokeLinecap="round"
        strokeDasharray={C} transform="rotate(-90 20 20)"
        initial={{ strokeDashoffset: C }} animate={{ strokeDashoffset: C * (1 - progresso) }}
        transition={{ duration: 0.8, ease: 'easeOut' }}
      />
    </svg>
  );
}

export function Painel() {
  const hoje = planosPendentes.filter((p) => p.urgente).length;
  return (
    <>
      <section className="hero">
        <div className="hero-texto">
          <p style={{ fontSize: 13, color: '#2E4A36' }}>Quarta, 9 de dezembro</p>
          <h1>Bom dia, [NOME]</h1>
          <p style={{ fontSize: 15, color: '#22382A' }}>{agendaHoje.length} consultas hoje e {hoje} planos para entregar.</p>
        </div>
        <div className="hero-img">
          <img src="/hero-bowl.jpg" alt="Tigela com iogurte, kiwi, morango, mirtilo e granola" />
        </div>
      </section>

      <div className="cols">
        <section className="card col-3">
          <div className="card-titulo">
            <h2>Agenda de hoje</h2>
            <Link to="/agenda" style={{ fontSize: 14, fontWeight: 600 }}>Semana inteira</Link>
          </div>
          <motion.div variants={lista} initial="hidden" animate="show">
            {agendaHoje.map((c, i) => {
              const s = statusVisual[c.status];
              return (
                <motion.div key={c.hora} variants={itemAnim} className={`linha-agenda ${c.status === 'proxima' ? 'proxima' : ''} ${c.status === 'feita' ? 'feita' : ''}`}>
                  <span style={{ fontWeight: 700, fontSize: 14, width: 46, color: '#56685C' }}>{c.hora}</span>
                  <div className="avatar" style={{ background: avatares[i % 6][0], color: avatares[i % 6][1] }}>{iniciais(c.paciente)}</div>
                  <div style={{ flex: '1 1 140px', minWidth: 0 }}>
                    <p style={{ fontWeight: 600, fontSize: 15 }}>{c.paciente}</p>
                    <p className="muted">{c.tipo}</p>
                  </div>
                  <span className="tag" style={{ background: s.bg, color: s.fg }}>{s.label}</span>
                </motion.div>
              );
            })}
          </motion.div>
        </section>

        <div className="col-2">
          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#2F7D4F', fontSize: 13, fontWeight: 700 }}>
              <Clock size={18} aria-hidden="true" /> Próximo atendimento · em 25 min
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div className="avatar" style={{ width: 52, height: 52, borderRadius: 16, fontSize: 18, background: '#FDE7C8', color: '#9A5B0B' }}>LP</div>
              <div>
                <p style={{ fontSize: 18, fontWeight: 700 }}>Luana Prado</p>
                <p className="muted">28 anos · 4ª consulta</p>
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <span className="chip" style={{ background: '#F2F6F1', color: '#3F5146' }}><CalendarDays size={15} aria-hidden="true" />11:00 · Presencial</span>
              <span className="chip" style={{ background: '#F6DDE8', color: '#8C2453' }}><Heart size={15} aria-hidden="true" />Gestante · 24 sem</span>
              <span className="chip" style={{ background: '#E4F2E8', color: '#1F5C38' }}><TrendingDown size={15} aria-hidden="true" />-1,2 kg no último mês</span>
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <Link to="/consulta" className="btn primario" style={{ flex: 1 }}><Play size={16} fill="currentColor" aria-hidden="true" />Iniciar consulta</Link>
              <Link to="/consulta" className="btn">Prontuário</Link>
            </div>
          </section>

          <section className="card">
            <div className="card-titulo">
              <h2>Planos a entregar</h2>
              <span className="tag" style={{ background: '#FFE9D6', color: '#A3480C' }}>{hoje} hoje</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {planosPendentes.map((p) => (
                <Link key={p.paciente} to="/plano" style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 14px', borderRadius: 14, background: '#F6F9F5', color: '#15241B' }}>
                  <Anel progresso={p.progresso} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontWeight: 600, fontSize: 15 }}>{p.paciente}</p>
                    <p className="muted">{p.etapa}</p>
                  </div>
                  <span style={{ fontSize: 13, fontWeight: 700, color: p.urgente ? '#D9661B' : '#56685C' }}>{p.prazo}</span>
                </Link>
              ))}
            </div>
          </section>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
            <Link to="/consulta" style={{ borderRadius: 18, padding: 18, background: '#E4F2E8', color: '#1F5C38', fontWeight: 700, fontSize: 15, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <Plus size={24} aria-hidden="true" />Nova consulta
            </Link>
            <Link to="/plano" style={{ borderRadius: 18, padding: 18, background: '#FFF1DC', color: '#8A4B06', fontWeight: 700, fontSize: 15, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <Utensils size={24} aria-hidden="true" />Novo plano
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
