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

## Homologação de 13/12/2026

Worker publicado manualmente na versão 1c1823d9-a978-4b37-a920-cb3c43098b4d. O D1 remoto recebeu as migrações 0005 a 0009 após aplicação local de 0001 a 0009. O deploy de código não executa migrações. A rota /health verifica a conexão, sem validar o esquema.

O Worker usa o segredo existente PASSWORD_PEPPER. Nunca o inclua no repositório. As variáveis remotas CLINICAL_PREVIEW=true e NW_SYNC=1 habilitam respectivamente a API de testes e a réplica para proprietários. Para suspender a réplica, altere NW_SYNC para 0. Para suspender a API, altere CLINICAL_PREVIEW para false e confirme HTTP 503 em /api/workspaces. Confira as duas variáveis após cada deploy e garanta que a main contenha as alterações antes de substituir a versão manual.

No desktop, em Configurações, use a origem HTTPS do Worker, faça login com a conta de teste e selecione Consultório completo. Confira as duas identidades antes da primeira confirmação. O Worker limita o corpo de cada envio de réplica a 4 MiB. Lotes maiores precisam de fracionamento ainda não implementado. Não houve ensaio de carga em nuvem.

## Evidências e limites

O teste tests/cloudflare-preview.mjs roda por padrão no Worker local. A opção --remote cria duas contas fictícias persistentes por execução no D1 de homologação. O teste confirmou cadastro, login, atributos do cookie, rejeição de origem externa, isolamento, paciente, consulta, plano em rascunho, conflito por geração, cópia por réplica e encerramento das sessões. A primeira tentativa identificou o limite de consultas compostas do D1. A segunda passou com grupos de até cinco termos. Os ensaios locais do cliente usam dois bancos SQLite. Ainda falta validar a versão instalada em dois dispositivos contra o Worker.

A homologação é pública e aceita cadastros. Use somente dados fictícios. Antes de admitir dados reais, documente responsáveis, finalidade e hipótese legal para dados de saúde, retenção e descarte, atendimento aos titulares, fornecedores e transferências internacionais. Valide recuperação de backup, resposta a incidentes e proteção dos dispositivos. Registre a revisão independente no formulário HOMOLOGACAO-INDEPENDENTE.md. Estes testes não certificam conformidade.

Referência [LGPD, arts. 11, 18, 33 e 46 a 48](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm).
