import { Component, lazy, StrictMode, Suspense, type ReactNode } from 'react';
import { preference, setDark } from '@/lib/appearance';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Activation } from '@/pages/Activation';
import { Layout } from '@/components/Layout';
import { Painel } from '@/pages/Painel';
const DemoPainel = lazy(() => import('@/pages/DemoPainel').then((m) => ({ default: m.DemoPainel })));
const DemoConsulta = lazy(() => import('@/pages/DemoConsulta').then((m) => ({ default: m.DemoConsulta })));
const DemoPlano = lazy(() => import('@/pages/DemoPlano').then((m) => ({ default: m.DemoPlano })));
const Clinica = lazy(() => import('@/pages/Clinica').then((m) => ({ default: m.Clinica })));
const PatientPortal = lazy(() => import('@/pages/Patient').then((m) => ({ default: m.PatientPortal })));
const Settings = lazy(() => import('@/pages/Settings').then((m) => ({ default: m.Settings })));
const SupportDocuments = lazy(() =>
  import('@/pages/SupportDocuments').then((m) => ({ default: m.SupportDocuments })),
);
const Planning = lazy(() => import('@/pages/Planning').then((m) => ({ default: m.Planning })));
const Foods = lazy(() => import('@/pages/Nutrition').then((m) => ({ default: m.Foods })));
const DietPlans = lazy(() => import('@/pages/Nutrition').then((m) => ({ default: m.DietPlans })));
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

setDark(preference('dark'));
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PreviewBoundary>
      <MotionConfig reducedMotion="user">
        <Activation>
          <HashRouter>
            <Suspense
              fallback={
                <p role="status" className="p-8 text-sm text-muted-foreground">
                  Carregando…
                </p>
              }
            >
              <Routes>
                <Route path="paciente" element={<PatientPortal />} />
                <Route element={<Layout />}>
                  <Route index element={<Painel />} />
                  <Route path="demo" element={<DemoPainel />} />
                  <Route path="demo/consulta" element={<DemoConsulta />} />
                  <Route path="demo/plano" element={<DemoPlano />} />
                  <Route path="consulta" element={<Navigate to="/clinica" replace />} />
                  <Route path="plano" element={<Navigate to="/dietas" replace />} />
                  <Route path="clinica" element={<Clinica />} />
                  <Route path="agenda" element={<Clinica agendaOnly />} />
                  <Route path="alimentos" element={<Foods />} />
                  <Route path="dietas" element={<DietPlans />} />
                  <Route path="planejamento" element={<Planning />} />
                  <Route path="apoio" element={<SupportDocuments mode="support" />} />
                  <Route path="documentos" element={<SupportDocuments mode="documents" />} />
                  <Route path="config" element={<Settings />} />
                  <Route path="*" element={<EmBreve />} />
                </Route>
              </Routes>
            </Suspense>
          </HashRouter>
        </Activation>
      </MotionConfig>
    </PreviewBoundary>
  </StrictMode>,
);
