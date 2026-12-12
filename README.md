# NutriWay

Sistema nutricional independente, web-first na experiência e offline-first no desktop, com banco próprio. React + TypeScript + Vite e Electron compartilham a interface do nutricionista; PWA própria para o paciente. Não há importação ou migração de banco do NutriDesk.

## Arquitetura planejada

- apps/web: interface do nutricionista
- apps/desktop: Electron e SQLite local, sem internet obrigatória
- apps/patient: PWA do paciente
- apps/api: contratos de API, adaptadores Node/self-hosted e Cloudflare Worker/D1/R2 opcionais
- packages/shared: tipos/validações; extrair pacotes de UI, domínio clínico, nutrição, dados, otimização, sync e documentos conforme necessidade

Core sem API ou assinatura paga obrigatória; nuvem e serviços gerenciados opcionais. Multi-tenant por consultório com autorização, integridade referencial, governança LGPD e auditoria. Fórmulas clínicas versionadas, testadas e compartilhadas; publicação de prescrições exige aprovação profissional.

## Status

P0–P16 implementados em nível de pré-produção: autenticação e consultórios, pacientes e consultas, avaliação (adulto e pediatria OMS), catálogo TACO e receitas, editor de dietas versionado, laboratório e qualidade proteica, planejamento, portal do paciente, desktop offline com SQLite, sincronização, apoio clínico e PDFs. Validação clínica independente, revisão LGPD e licenças de redistribuição (TACO/OMS) continuam obrigatórias antes de uso com pacientes reais. Ver [consolidação](docs/CONSOLIDACAO.md), [roadmap P0–P16](docs/ROADMAP.md) e [instalação e atualização P16](docs/P16.md). O pipeline gera candidatos Windows/Linux; não publica releases clínicas automaticamente. Ver [formulário de homologação independente](docs/HOMOLOGACAO-INDEPENDENTE.md).

- `/` — painel do dia com dados reais do consultório
- `/clinica`, `/dietas`, `/alimentos`, `/planejamento`, `/apoio`, `/documentos` — áreas clínicas
- `/demo` — demonstração com dados fictícios (usada no QA visual do P1)
- [Direção visual](docs/UI.md) · [Revisão e critérios de UI](docs/UI-REVIEW.md)

## Desenvolvimento

```bash
npm ci
npm run check   # format:check, lint, typecheck, testes e build
npm run dev -w @nutriway/web
```

UI: shadcn/ui (Tailwind v4 + Radix) em `apps/web/src/components/ui`, ícones lucide-react, animações motion. Novos componentes: `npx shadcn@latest add <nome>` em `apps/web`. Código formatado com Prettier e verificado com ESLint.
