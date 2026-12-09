# Cloudflare — NutriWay

- Conta: nutricionistaalmeidavh@gmail.com.
- Worker: nutriway — https://nutriway.nutricionistaalmeidavh.workers.dev
- D1: nutriway, binding DB, banco independente e inicialmente vazio.
- GitHub: nutricionistaalmeidavh-spec/NutriWay, branch de produção main.
- Cloudflare é opcional; nenhum serviço pago foi ativado. R2 fica fora desta implantação.

## Workers Builds (configuração de deploy)

Na página do Worker, Settings > Builds > Connect, selecionar o repositório NutriWay e a branch main, sem previews. O registro de conexão do repositório foi criado pela API; o gatilho precisa ser ativado no dashboard com o token de build gerenciado da Cloudflare. Não copiar tokens para o repositório.

Root directory: /
Build command: npm ci && npm run build -w @nutriway/web
Deploy command: npx --yes wrangler@4 deploy --config apps/api/wrangler.toml

O comando usa Wrangler v4; fixar versão/lockfile em uma próxima revisão. O build da interface é servido como static assets. /health consulta SELECT 1 no D1; não expõe dados. /api/* ainda não oferece endpoints clínicos.

## Banco
Não aplicar a migration antiga da main. O schema revisado no PR de P0 ainda está em validação; após seu merge e revisão, aplicar a migration do banco novo explicitamente. Deploys de código não executam migrations automaticamente. Não inserir dados reais antes da autenticação, segurança e governança clínica.

Referências: https://developers.cloudflare.com/workers/ci-cd/builds/configuration/ e https://developers.cloudflare.com/workers/static-assets/
