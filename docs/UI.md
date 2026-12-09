# UI/UX — NutriWay

Canvas com as telas: https://claude.ai/artifact/KnTgmRWHBK9kgqXnEpd8Je
Fontes das telas: `docs/design/*.dc.html` (cópia do canvas, referência para o `apps/web`).

## Identidade
- Fonte: Plus Jakarta Sans (400–800)
- Verde principal `#2F7D4F` · hover `#1F5C38` · fundo `#F3F6F2` · texto `#15241B` · texto secundário `#56685C`
- Faixa de boas-vindas em verde-sálvia `#B5C3A9` com foto de alimentos (`docs/design/assets/hero-bowl.jpg`, gerada por IA)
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
