# Consolidação pós-P15

- P2: recebimento confirmado pelo proprietário em 10/12/2026.
- P4: 28.240 linhas LMS em 12 tabelas OMS 2006/2007, por sexo, idade e posição/medida; referência incorporada no avaliador. NutriDesk e Gestão Amamentação consultados como referência de tabelas e integração; escolhida a fonte oficial original, sem migração de pacientes. Valores históricos de referência manual preservados. Atribuição e blobs em `packages/shared/src/who-data/SOURCES.json`; revisão de permissões de redistribuição comercial e validação clínica independente permanecem obrigatórias antes de produção.
- P7: 251 observações fecais, 311 perfis ileais parciais, além de 17 referências exploratórias anteriores. Sem DIAAS completo quando falta algum grupo indispensável. Dataset Mendeley não obtido; nenhuma imputação.
- P8: otimização por sugestão; não substitui alimentos automaticamente. Calendário compara planos publicados selecionados pelo profissional, quantidade de planos distintos, limite de repetições consecutivas e custo informado por dia/plano. Custo desconhecido não vira zero; não é um otimizador automático de diversidade de ingredientes nem consulta preços de mercado.
- P9: ficha técnica com peso bruto/líquido, fator de correção, rendimento, número de porções, medidas de preparo e custo; calendário diário/semanal/mensal e lista de compras. Preserva semanas e grava somente após confirmação.
- P10: nenhuma exclusão automática. Retenção, exportação e exercício de direitos dependem de política de guarda e validação LGPD.
- P12: manifesto SHA-256, comparação semântica e transporte de registros alterados; mantém guardas de geração, autorização owner e conflito explícito. Limites 10 mil registros e 32 MB por réplica continuam; sem paginação de volumes superiores, sincronização de arquivos externos ou outbox durável completo.
- P13: periodização opcional no editor e snapshot da prescrição; metas por tipo de dia e alertas de divergência. Sem prescrição automática.
- P14: PDF 1.7 textual, mapas ToUnicode, estrutura etiquetada, hierarquia visual, logotipo, seções, idioma pt-BR, metadados e paginação. PDF/UA não certificado; caracteres fora das fontes suportadas exigem impressão alternativa.

Nenhum serviço pago obrigatório, nenhuma migração de prontuários ou pacientes, nenhuma release ou ativação de produção. Verificar o CI do HEAD do PR #10 antes de merge.
