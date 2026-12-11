# Modelos anatômicos 3D: proveniência

Malha de superfície derivada de MakeHuman hm08, commit a8bc2d54ff0ac92e78ff71431b1023eda42bf482, arquivo `makehuman/data/3dobjs/base.obj`, grupo `body`. Foram excluídos helpers, cabelo, dentes, olhos auxiliares e marcadores de rig. Os modelos adulto jovem feminino e masculino são médias dos três alvos macro de ancestralidade (african, asian, caucasian) da mesma versão, com pesos 1/3. Malha normalizada a 1,8 unidade, posições quantizadas em 0,0001 unidade, triângulos indexados. Não são representações do corpo de nenhum paciente.

Licença dos **ativos**: CC0 1.0 Universal. O código AGPL do MakeHuman não é incorporado ao NutriWay. Fonte e licença: https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/LICENSE.md e https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/LICENSE.ASSETS.md .

Arquivos originais: `makehuman/data/targets/macrodetails/{african,asian,caucasian}-{female,male}-young.target` e `makehuman/data/3dobjs/base.obj`. Modelo incorporado no código-fonte, sem busca de ativos em execução. O motor Three.js é MIT. Pontos de medição são aproximações de superfície, não validados clinicamente; o profissional deve identificar os marcos por palpação. Nenhuma forma corporal é inferida das medidas.

## Visualizador

Three.js e OrbitControls são empacotados junto com o aplicativo. Renderização sob demanda, sem loop contínuo; limite de densidade de pixels para celular; descarte de geometrias, materiais, controles e contexto WebGL ao sair. O fallback 2D preserva as mesmas medidas. O marcador usa interseção de raio com a superfície real, aproximação baseada nas articulações do modelo e oclusão pelo próprio corpo. A posição não foi homologada em estudo clínico. Circunferências apontam regiões genéricas, não calculam a anatomia a partir do valor. A malha não tem órgãos internos e não se deforma com medidas.
