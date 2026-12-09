# Revisão da direção visual — PR #1

Base: análise estática de Main.dc.html, Prontuario.dc.html, Plano.dc.html, canvas.json e UI.md em bd6cd17. Não foi feita captura renderizada do canvas nem teste real; os arquivos dependem de support.js ausente e sintaxe DCLogic/sc-for/sc-if. Preservar os protótipos originais.

## Manter
- Identidade verde #2F7D4F, fundo #F3F6F2, sálvia #B5C3A9, Plus Jakarta Sans; cards claros, avatares pastel e ícones lineares.
- Painel de hoje orientado a agenda, próximo atendimento e planos pendentes, em vez de BI genérico.
- Consulta guiada em seis etapas livres e resumo clínico lateral; recordatório e preferências alimentam o plano.
- Editor com refeições e painel de metas lado a lado, início por recordatório/modelo/em branco, ação de desfazer.
- Dados e fotografias somente fictícios/licenciados nos protótipos.

## Corrigir para P1 e fases clínicas
| Área | Evidência / risco | Ajuste |
|---|---|---|
| Assets | support.js não está no tree; hero usa /_blob/... apesar de assets/hero-bowl.jpg; fontes Google remotas | React real, imagem local, fonte local licenciada, ícones locais e funcionamento sem rede |
| Shell | Sidebar fixa até 760px; links #; mobile esconde spans dos rótulos | Sidebar recolhível, navegação real, nomes acessíveis, indicador de sync e layout mobile com rótulos |
| Dashboard | Hero 180px e min-height 900px; resumo e prazos estáticos; perda de peso em gestante com badge verde | Hero adaptável/compactável, densidade e estados vazios, agenda em evidência; cor neutra para variação clínica, contexto da gestação e sem julgar melhora automaticamente |
| Consulta | inputs todos texto, duas colunas inclusive mobile, etapas e autosave estáticos; exemplo Pollock 7 incompleto | Tipos de campo adequados, unidade/validação/teclado, uma coluna no celular, salvar de verdade com status e erro, resumo de último dado/data, completude derivada; não calcular com dobras ausentes |
| Recordatório | Refeições em texto livre; import demonstrativo adiciona itens que não aparecem no relato | Estruturar alimento/porção/horário, resolver correspondências, distinguir alergia/contraindicação/preferência, mostrar diff e confirmar; nunca inventar alimento ou quantidade |
| Plano | Botões demonstrativos sem handlers; macros fixas e total/alerta hardcoded; medidas sem edição | Busca alimento, edição em linha g/medida, troca/remover/duplicar, versão e salvar, painel sticky em desktop, análise avançada em aba/drawer; metas coerentes e excedentes explícitos; dados ausentes não viram zero |
| Visual | Cards e superfícies predominantemente planos; repetição de styles inline | Tokens, hierarquia tipográfica e espaçamento, bordas/sombra sutis, cores semânticas acessíveis; motion 120–200ms opcional, prefers-reduced-motion |
| Acessibilidade | Rótulos ocultos mobile e contraste/foco não auditados | WCAG AA como alvo, foco visível, navegação teclado, tooltip de ícone, não depender só de cor, testes por viewport e leitores de tela |
| Escopo | Apenas 3 telas | Completar pacientes/lista, agenda, alimentos/receitas, evolução, laboratório, configurações e portal paciente, conforme roadmap; sem inventar UI já concluída |

## Aceite visual
P1: dashboard, consulta e plano clicáveis com dados fictícios; layout 1440, 1366x768, 1024 e 390px, sem overflow horizontal não intencional. Estados loading/vazio/erro/offline/salvo/pendente, foco e teclado, contraste e motion reduzido. Capturar screenshots via Playwright e revisar antes de estender a UI. O fluxo visual aprovado serve de base, não exige replicar o código do canvas.

## Reavaliação PR #2
O merge 6cba406 resolveu scaffold React, shadcn/Tailwind, asset/fonte local e motion global. A consolidação P1 corrige menu, identificação do exemplo, rascunho em memória, edição demonstrativa e indicadores sem macros inventados. Mantém identidade. Teste de browser e screenshots ainda precisam ser verificados no CI; nenhuma persistência clínica ou PDF é apresentada como pronta.
