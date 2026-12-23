# UI/UX — NutriWay

Canvas com as telas: https://claude.ai/artifact/KnTgmRWHBK9kgqXnEpd8Je
Fontes das telas: `docs/design/*.dc.html` (cópia do canvas, referência para o `apps/web`).

## Identidade
- Fonte: Plus Jakarta Sans (400–800)
- Verde principal `#2F7D4F` · hover `#1F5C38` · fundo `#F3F6F2` · texto `#15241B` · texto secundário `#56685C`
- Faixa de boas-vindas em verde-sálvia `#B5C3A9` com foto de alimentos (`apps/web/public/hero-bowl.jpg`, gerada por IA)
- Cards brancos sem borda, raio 18–22 px; avatares com iniciais em tons pastel; ícones em traço
- Desktop-first (1440 px); no celular o menu vira barra de ícones no topo

## Telas
1. **Painel do dia** — agenda de hoje, próximo atendimento (com etiquetas e "Iniciar consulta"), planos a entregar com anel de progresso, atalhos.
2. **Consulta — fluxo guiado** — 6 etapas (Anamnese → Recordatório e preferências → Antropometria → Exames → Gasto energético → Entrega). Guiado com Anterior/Próxima, mas qualquer etapa é clicável para voltar ou adiantar; cada uma mostra Completo / Pendente / Não iniciado.
3. **Montagem do plano** — refeições à esquerda, meta e macros ao vivo à direita. Início por **"Começar do recordatório"**: importa as refeições do recordatório e remove alimentos recusados nas preferências; também modelo ou em branco.

## Decisões
- Menos métricas no painel; relatórios e gráficos vão para uma área própria.
- Recordatório + preferências alimentam o plano (requisito do P0).

## Implementação (apps/web)
- shadcn/ui (estilo new-york) sobre Tailwind v4; tema em `apps/web/src/index.css` com as cores acima mapeadas para os tokens do shadcn (`primary`, `secondary`, `muted`…).
- Componentes atuais: Button, Card, Badge, Input, Label, Progress, Avatar.
- Ícones: lucide-react. Animações: motion.

## Sistema visual (afinamento dez/2026)
Tokens ficam num único bloco claro e num único bloco escuro no topo de `apps/web/src/index.css`.
- **Texto:** `text-caption` 13 px · `text-body` 15 px · `text-title` 19 px (título de cartão) · `.nw-page-title` (título de página, 22–28 px). Evite `text-[Npx]`; o teste `tests/ui-tokens.test.ts` acusa tamanhos avulsos.
- **Raios:** controle 12 · bloco 16 · cartão 20 · diálogo 24 (`--nw-r-*`).
- **Campos:** `.nw-field` para input, select e textarea (44 px, borda `--input`, foco com halo verde).
- **Superfícies:** `.nw-topbar` (faixa superior translúcida), `.nw-env` (ambiente e rede), `.nw-row` + `.nw-initials` (linhas de lista), tabelas de dados com cabeçalho discreto e números alinhados à direita (`.nw-num`).
- **Merge de classes:** `cn()` reconhece a escala própria como tamanho de fonte; sem isso `text-caption` apagava a cor do botão.

## Padrões da revisão completa (dez/2026)

- **Editor de plano:** uma linha por alimento (nome, origem, kcal, gramas, medida) e ações no menu "⋯" (`RowMenu`). O arranjo segue a largura do cartão (`@container meal`), não a da tela.
- **Consulta:** ocupa a tela toda, com cabeçalho do paciente, etapas (`.nw-stepper`) e uma ação principal ("Próxima"; na última etapa, "Concluir consulta"). A seta do cabeçalho volta para a lista.
- **Acesso:** sem conta, o menu não aparece em Hoje, Pacientes e Agenda.
- **Diário do paciente:** textos vêm de `lib/journal.ts`, iguais no portal e no consultório. Nome interno de campo nunca aparece.
- **Celular:** uma barra no topo com busca, ajuda e menu; o conteúdo vem logo depois.
- **Avisos:** caixa colorida só para resultado de ação ou problema; contagem usa `.nw-quiet`.
- **Cartões:** lisos, sem degradê nem faixa colorida.

## Fluxo clínico sem redigitação (dez/2026)

- **Relato da anamnese no plano** (`AnamnesisNotes`): mostra o texto original das últimas consultas, com data, no editor e na confirmação de publicação. Os termos sugeridos só viram restrição quando o profissional toca em "Bloquear". Nunca incluir sozinho. "Glúten", "leite" e "lactose" bloqueiam o grupo inteiro (`docs/RESTRICOES.md`); os outros termos comparam nomes.
- **Conferência de rótulo:** alimento que pode conter o grupo aparece em "Confira o rótulo antes de publicar" e exige a confirmação do profissional. Qualquer mudança no plano, desfazer incluído, desmarca a confirmação.
- **Avaliação:** idade (na data da consulta) e sexo vêm do cadastro, com a origem escrita abaixo do campo (`.nw-hint`). Peso e altura anteriores são só referência. Menor de 18 anos abre no protocolo pediátrico.
- **Plano:** salva sozinho 2,5 s após a última mudança, sem travar a digitação. Rascunho incompleto não é enviado, e uma falha fica escrita no cabeçalho.
- **Semana e calendário:** carregam ao abrir e ao trocar a data. Qualquer dia escolhido vai para o início do período.
- **Custos:** um preço por alimento, válido em todas as refeições e alternativas.
- **Código do portal:** WhatsApp, copiar mensagem ou copiar código. O profissional confere e envia.
- **Datas de registro** passam por `localInstant`: o banco grava em UTC.

## Cor com função (dez/2026)

A cor diz para onde a ação leva. Mapa em `lib/tones.ts` e `components/ui/tone-icon.tsx`.

| Tom | Área e ações |
|---|---|
| Verde | marca, ação principal, confirmar, alimentos |
| Azul | agenda, reagendar, documentos |
| Lilás | pacientes e prontuário |
| Âmbar | planos e rascunhos |
| Turquesa | planejamento |
| Vinho | apoio clínico e portal do paciente |
| Vermelho | bloquear, remover, arquivar e revogar |

- **Verde cheio** continua só na ação principal. As outras usam tom suave (`variant="blue"`, `amber`…).
- **Cor cheia** (`nw-solid`) fica nos destaques: título da área, indicadores, refeições e macros.
- **Refeições** têm ícone e cor pelo horário; **macros** têm cor fixa (proteína vinho, carboidrato âmbar, lipídeo azul, fibra turquesa).
- **Paciente** tem sempre a mesma cor em todas as listas.
- A cor nunca vai sozinha: há sempre texto ou ícone junto.
