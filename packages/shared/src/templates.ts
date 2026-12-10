export const anamnesisTemplates = [
  {
    id: 'geral',
    name: 'Clínica geral',
    fields: {
      complaint: 'Queixa principal e objetivos do paciente:\n',
      history: 'Histórico pessoal e familiar; condições clínicas e exames anteriores:\n',
      routine: 'Rotina alimentar, sono, atividade física e trabalho:\n',
      medications: 'Medicamentos, suplementos e acompanhamento de saúde:\n',
    },
  },
  {
    id: 'esportiva',
    name: 'Nutrição esportiva',
    fields: {
      complaint: 'Modalidade, objetivos e calendário esportivo:\n',
      history: 'Histórico de lesões, saúde e avaliações anteriores:\n',
      routine: 'Treinos: frequência, duração, intensidade, horários; sono e recuperação:\n',
      medications: 'Suplementação, medicamentos e tolerância:\n',
    },
  },
  {
    id: 'pediatrica',
    name: 'Pediatria',
    fields: {
      complaint: 'Motivo do atendimento e relato do responsável:\n',
      history: 'Nascimento, desenvolvimento, crescimento, doenças e histórico familiar:\n',
      routine: 'Rotina familiar, alimentação, escola, sono e atividade:\n',
      medications: 'Medicamentos, suplementos e acompanhamento pediátrico:\n',
    },
  },
  {
    id: 'geriatria',
    name: 'Pessoa idosa',
    fields: {
      complaint: 'Objetivos, apetite e funcionalidade:\n',
      history: 'Condições clínicas, alterações de peso, saúde oral e deglutição:\n',
      routine: 'Autonomia, refeições, acesso aos alimentos, sono e atividade:\n',
      medications: 'Medicamentos, suplementos e rede de cuidado:\n',
    },
  },
] as const;
