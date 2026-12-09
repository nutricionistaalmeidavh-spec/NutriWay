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

PR #1 integrou a estrutura inicial, schema D1 preliminar e três protótipos visuais. O app ainda não está implementado. Próximo passo: P0 (fundação/segurança/persistência) e P1 (scaffold e design system com os fluxos do Claude).

- [Roadmap P0–P16](docs/ROADMAP.md)
- [Direção visual original](docs/UI.md)
- [Revisão e critérios de UI](docs/UI-REVIEW.md)

Os protótipos em docs/design são referência do canvas, não código de produção.
