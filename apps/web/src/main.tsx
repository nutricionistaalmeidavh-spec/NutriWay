import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Painel } from './pages/Painel';
import { Consulta } from './pages/Consulta';
import { Plano } from './pages/Plano';
import './styles.css';

function EmBreve() {
  return <div className="card"><h2 style={{ fontSize: 19 }}>Em breve</h2><p className="muted" style={{ marginTop: 6 }}>Esta área entra nas próximas etapas do roadmap.</p></div>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Painel />} />
          <Route path="consulta" element={<Consulta />} />
          <Route path="plano" element={<Plano />} />
          <Route path="*" element={<EmBreve />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
