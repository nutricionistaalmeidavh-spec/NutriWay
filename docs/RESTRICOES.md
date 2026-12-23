# Restrições por grupo: glúten, leite e lactose

Lista e decisões validadas por Victor, nutricionista, em 23/12/2026. Mudança na lista exige nova validação.

## O que cada termo faz

| Termo no plano | Grupo | Bloqueia (TACO) | Pede conferência (TACO) |
|---|---|---|---|
| glúten, trigo, celíaco, doença celíaca | glúten | 52 | 46 |
| leite, laticínios, APLV, caseína, proteína do leite | leite (alergia) | 42 | 69 |
| lactose | lactose (intolerância) | 24 | 87 |
| qualquer outro | nenhum | procura no nome, na marca e nos alérgenos | não se aplica |

- **Bloqueia:** o plano não publica.
- **Pede conferência:** o plano só publica com a confirmação de que o rótulo foi conferido. A confirmação fica gravada na versão publicada.
- Substituições e ingredientes de receitas contam como os alimentos principais.

## Decisões

1. Aveia bloqueia no glúten. A RDC 727/2022 da Anvisa a lista com trigo, centeio e cevada.
2. Shoyu, caldo em tablete e tempero pronto: conferir.
3. Iogurte e queijo maturado, na lactose: conferir. Na alergia ao leite, bloqueiam.
4. Margarina: conferir, no leite e na lactose.
5. Conferir exige confirmação do profissional.
6. Leite e lactose são grupos separados.
7. Planos já publicados ficam como estão.
8. Nome com "sem glúten" ou "zero lactose": conferir.
9. "Trigo" aciona o grupo do glúten. Quem tem só alergia a trigo também fica sem cevada, centeio e aveia.

## Alimentos próprios e importados

Valem as palavras do nome (`packages/shared/src/restrictions.ts`) e os alérgenos declarados. A marca não conta. Exceções: leite de coco, couve-manteiga, manteiga de amendoim, tofu e, no glúten, pão de queijo, biscoito de polvilho e trigo sarraceno.

Nome com "sem glúten" ou "zero lactose" pede conferência em vez de bloquear. Sem isso, nenhum pão sem glúten poderia entrar no plano de um celíaco. Alérgeno declarado que contradiz o nome volta a bloquear.

## Planos publicados e sincronização

A versão publicada grava `restrictionRules: 1`. A sincronização refaz a conta de cada plano publicado. Os que não têm esse campo são conferidos pela regra antiga, só por nome, e continuam válidos. Atualize todos os computadores do consultório juntos: uma versão antiga do Desktop ainda compara nomes e pode recusar, por exemplo, um plano novo com restrição "leite" e leite de coco.

## Limites

A TACO não informa ingredientes: a classificação usa o nome e a receita usual. Nada aqui declara um alimento seguro.
