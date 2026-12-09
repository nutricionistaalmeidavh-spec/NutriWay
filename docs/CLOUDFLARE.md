# Cloudflare — NutriWay

- Conta: nutricionistaalmeidavh@gmail.com.
- Worker: nutriway — https://nutriway.nutricionistaalmeidavh.workers.dev
- D1: nutriway, binding DB, banco independente e inicialmente vazio.
- GitHub: nutricionistaalmeidavh-spec/NutriWay, branch de produção main.
- Cloudflare é opcional; nenhum serviço pago foi ativado. R2 fica fora desta implantação.

## Workers Builds (configuração de deploy)

Integração nativa Workers Builds criada pela API em 09/12/2026. Gatilho NutriWay — main, repositório NutriWay, branch main, sem previews. Utiliza uma credencial de build já cadastrada na mesma conta (compartilhada com PDV); não há segredo no repositório. Recomenda-se credencial exclusiva quando disponível. A primeira execução e o acionamento por push devem ser verificados no painel Builds.

Root directory: /
Build command: npm ci && npm run build -w @nutriway/web
Deploy command: npx --yes wrangler@4 deploy --config apps/api/wrangler.toml

O comando usa Wrangler v4; fixar versão/lockfile em uma próxima revisão. O build da interface é servido como static assets. /health consulta SELECT 1 no D1; não expõe dados. /api/* ainda não oferece endpoints clínicos.

## Banco
Não aplicar a migration antiga da main. O schema revisado no PR de P0 ainda está em validação; após seu merge e revisão, aplicar a migration do banco novo explicitamente. Deploys de código não executam migrations automaticamente. Não inserir dados reais antes da autenticação, segurança e governança clínica.

Referências: https://developers.cloudflare.com/workers/ci-cd/builds/configuration/ e https://developers.cloudflare.com/workers/static-assets/
