import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { Layout } from '@/components/Layout';
import { Painel } from '@/pages/Painel';
import { Consulta } from '@/pages/Consulta';
import { Plano } from '@/pages/Plano';
import { Clinica } from '@/pages/Clinica';
import { PatientPortal } from '@/pages/Patient';
import { Settings } from '@/pages/Settings';
import { SupportDocuments } from '@/pages/SupportDocuments';
import { Planning } from '@/pages/Planning';
import { Foods, DietPlans } from '@/pages/Nutrition';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import './index.css';

class PreviewBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main role="alert" className="p-8">
        <h1>Não foi possível abrir a demonstração</h1>
        <button className="mt-4 rounded-xl border p-3" onClick={() => window.location.reload()}>
          Tentar novamente
        </button>
      </main>
    ) : (
      this.props.children
    );
  }
}

function EmBreve() {
  return (
    <Card className="gap-1.5">
      <CardTitle>Em breve</CardTitle>
      <CardDescription>Esta área entra nas próximas etapas do roadmap.</CardDescription>
    </Card>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PreviewBoundary>
      <MotionConfig reducedMotion="user">
        <HashRouter>
          <Routes>
            <Route path="paciente" element={<PatientPortal />} />
            <Route element={<Layout />}>
              <Route index element={<Painel />} />
              <Route path="consulta" element={<Consulta />} />
              <Route path="plano" element={<Plano />} />
              <Route path="clinica" element={<Clinica />} />
              <Route path="alimentos" element={<Foods />} />
              <Route path="dietas" element={<DietPlans />} />
              <Route path="planejamento" element={<Planning />} />
              <Route path="apoio" element={<SupportDocuments mode="support" />} />
              <Route path="documentos" element={<SupportDocuments mode="documents" />} />
              <Route path="config" element={<Settings />} />
              <Route path="*" element={<EmBreve />} />
            </Route>
          </Routes>
        </HashRouter>
      </MotionConfig>
    </PreviewBoundary>
  </StrictMode>,
);
