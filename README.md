# NutriWay

Sistema para nutricionistas — **web-first**, com versão **desktop** (Electron) usando o mesmo front-end.
O nutricionista faz login e acessa seus dados de qualquer computador.

## Arquitetura

```
apps/
  web/       React + TypeScript (navegador e base do desktop)
  api/       Cloudflare Worker + D1 (dados) + R2 (PDFs, fotos, exames)
  desktop/   Electron carregando o app web (offline/sync no P2)
packages/
  shared/    tipos, cálculos nutricionais e validações compartilhados
docs/
  ROADMAP.md
```

### Princípios
- **Multi-tenant desde o dia 1:** toda tabela de dados clínicos tem `nutricionista_id`, filtrado sempre no backend.
- **LGPD:** dados de saúde → consentimento do paciente, log de acesso (`audit_log`), criptografia em trânsito e em repouso.
- **Cálculos no `packages/shared`:** fórmulas (GET, %G, macros) testadas e iguais no web e no desktop.
- **P0 100% online;** offline/sync do desktop só no P2.

## Status
Fase de concepção. UI das telas principais definida (docs/UI.md). Próximo passo: scaffold do `apps/web`.

Veja [docs/ROADMAP.md](docs/ROADMAP.md) e [docs/UI.md](docs/UI.md).

## Rodando o web
```bash
npm install
npm run dev -w @nutriway/web
```
UI: [shadcn/ui](https://ui.shadcn.com) (Tailwind v4 + Radix, componentes em `apps/web/src/components/ui`), [lucide-react](https://lucide.dev) (ícones) e [motion](https://motion.dev) (animações). Para novos componentes: `npx shadcn@latest add <nome>` dentro de `apps/web`.
