# Homologação independente — formulário de aceite

Este documento não certifica conformidade nem validação clínica. O sistema continua em pré-produção até a aprovação identificada dos responsáveis. Use exclusivamente pacientes fictícios nos ambientes de QA.

## Avaliação clínica independente

| Caso | Evidência a conferir | Aceite |
| --- | --- | --- |
| Adultos | Vetores independentes de Mifflin, Harris-Benedict, FAO/OMS, Pollock e Durnin-Womersley; unidades, população e ausência de medidas | Pendente |
| Pediatria | Tabelas OMS, sexo, idade, tipo de medida, LMS e casos limítrofes; conferir fonte e edição | Pendente |
| Dietas | Totais, receitas, rendimento, substituições, alérgenos desconhecidos, ausência de nutrientes e snapshot publicado | Pendente |
| Laboratório | Cobertura de aminoácidos e limites dos índices proteicos; não interpretar como diagnóstico | Pendente |
| Planejamento | Orçamento e diversidade; nenhuma publicação ou alteração automática; revisão profissional | Pendente |
| Documentos | Valores idênticos ao plano/evolução, leitura de tela, extração textual e impressão física | Pendente |

Registrar profissional revisor, qualificação, data, versão/commit, casos executados, fontes, divergências, evidência e decisão. Divergências críticas bloqueiam a implantação.

## Privacidade e segurança

- Inventariar dados clínicos, anexos, finalidade, base legal aplicável, agentes responsáveis, fluxos, operadores e destinatários; validar com o responsável pelo tratamento.
- Definir retenção por categoria, processo de exercício de direitos, exportação, correção e eliminação quando aplicável, sem apagar registros sujeitos a guarda obrigatória de forma automática.
- Validar isolamento entre consultórios, funções, revogação, acesso ao portal e trilha de auditoria. Conferir backup cifrado, recuperação, permissões de disco e TLS no self-host.
- Anexos são dados clínicos: importação explícita, acesso por sessão e paciente, hash e limite, sem leitura de pastas arbitrárias. Validação de formato não é varredura antimalware. Evitar abrir arquivos não confiáveis.
- Revisar logging, subprocessadores, resposta a incidentes, treinamento, atualização e processo de notificação conforme obrigações aplicáveis.
- Testar reabertura após revogação e recuperação de backup. Verificar política de descarte das cópias antigas, mídia de exportação e retenção de anexos.
- Rever licenças de bases e avisos de dependências, incluindo distribuição comercial de TACO/OMS.

Registrar responsável, evidências, decisão e riscos residuais. Não marcar como aprovado sem revisão independente. Não usar este formulário como parecer jurídico.

## Limites técnicos atuais

Réplica self-host com cota de 25 mil registros e 64 MB; leitura SQL paginada e controle de geração, transferência JSON ainda limitada a 68 MB. Não é transferência ilimitada; versões de cliente e servidor devem estar compatíveis com a tabela de anexos. Arquivos PDF/JPG/PNG até 1 MiB por anexo, guardados no SQLite para inclusão atômica no backup e na réplica, sem sincronização de diretórios externos. A política de retenção e eliminação não foi definida pelo responsável.

Relatório de desempenho do Chromium inclui contagem de requisições, concorrência, layouts, recálculo de estilos, tempo de tarefas/scripts e heap; não é um perfil de commits de cada componente React. O CI produz evidência em artifacts/clinical/performance.json.
