# Roadmap NutriWay

## P0 — MVP (web, online)
- Autenticação do nutricionista (conta, sessão, recuperação de senha)
- [x] Telas do apps/web (Painel, Consulta guiada, Plano) com shadcn/ui — dados de exemplo
- Painel do dia: agenda, próximo atendimento, planos a entregar
- Pacientes: cadastro, busca, histórico de consultas
- Consulta em fluxo guiado com etapas livres (ir e voltar)
- Anamnese por modelos (clínica, esportiva, gestante)
- Antropometria: peso, dobras, circunferências, %G (Pollock 3/7, Durnin-Womersley), gráfico de evolução
- Gasto energético: Harris-Benedict, Mifflin-St Jeor, FAO/OMS + fator de atividade
- Plano alimentar por refeição com base TACO, macros/micros em tempo real, substituições por grupo
- Iniciar o plano a partir do recordatório + preferências alimentares
- PDF com a marca do nutricionista (plano, orientações, evolução)
- Log de acesso (LGPD) e termo de consentimento

## P1 — Consultório
- Agenda com confirmação e lembrete de retorno
- Portal do paciente (PWA): plano, lista de compras, evolução
- Gráficos de evolução comparando consultas

## P2 — Desktop
- Electron com o mesmo front
- Cache local (SQLite/IndexedDB) e sincronização
- Diário alimentar do paciente com foto

## P3 — Inteligência
- Rascunho de cardápio por IA (sempre revisado pelo nutricionista)
- Exames bioquímicos com faixas de referência
- Integração WhatsApp

## P4 — Negócio
- Planos/assinatura, licença desktop + plano de sync
- Receitas próprias e banco de alimentos de marcas
- Multi-profissional (clínicas)
