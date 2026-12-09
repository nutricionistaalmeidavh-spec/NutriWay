import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Layout } from '@/components/Layout';
import { Painel } from '@/pages/Painel';
import { Consulta } from '@/pages/Consulta';
import { Plano } from '@/pages/Plano';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import './index.css';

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
    <MotionConfig reducedMotion="user">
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
    </MotionConfig>
  </StrictMode>,
);
