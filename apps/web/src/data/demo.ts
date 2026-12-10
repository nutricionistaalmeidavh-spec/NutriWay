// Dados de exemplo até a API (apps/api) estar ligada.

export type StatusConsulta = 'feita' | 'proxima' | 'confirmada' | 'pendente';

export interface Consulta {
  hora: string;
  paciente: string;
  tipo: string;
  status: StatusConsulta;
}

export const agendaHoje: Consulta[] = [
  { hora: '08:00', paciente: 'Mariana Souza', tipo: 'Retorno · emagrecimento', status: 'feita' },
  { hora: '09:30', paciente: 'Carlos Mendes', tipo: 'Primeira consulta · corrida', status: 'proxima' },
  { hora: '11:00', paciente: 'Luana Prado', tipo: 'Retorno · gestante', status: 'confirmada' },
  { hora: '14:00', paciente: 'Rafael Lima', tipo: 'Primeira consulta · clínica', status: 'confirmada' },
  { hora: '15:30', paciente: 'Beatriz Ramos', tipo: 'Retorno', status: 'pendente' },
  { hora: '17:00', paciente: 'João Pedro Alves', tipo: 'Online · retorno', status: 'confirmada' },
];

export interface PlanoPendente {
  paciente: string;
  etapa: string;
  prazo: string;
  urgente: boolean;
  progresso: number; // 0–1
}

export const planosPendentes: PlanoPendente[] = [
  {
    paciente: 'Carlos Mendes',
    etapa: 'Faltam as substituições',
    prazo: 'Hoje',
    urgente: true,
    progresso: 0.7,
  },
  {
    paciente: 'Mariana Souza',
    etapa: 'Ajustar calorias do retorno',
    prazo: 'Hoje',
    urgente: true,
    progresso: 0.4,
  },
  {
    paciente: 'Ana Clara Dias',
    etapa: 'Esperando o recordatório',
    prazo: 'Amanhã',
    urgente: false,
    progresso: 0.2,
  },
  { paciente: 'Pedro Henrique', etapa: 'Revisar e gerar PDF', prazo: 'Sex', urgente: false, progresso: 0.9 },
];

export interface Etapa {
  nome: string;
  dica: string;
  completa: boolean;
  pendente?: boolean;
  campos: [string, string][];
}

export const etapasConsulta: Etapa[] = [
  {
    nome: 'Anamnese',
    completa: true,
    dica: 'Histórico, rotina, sono, intestino e uso de suplementos.',
    campos: [
      ['Queixa principal', 'Melhorar o rendimento na meia maratona'],
      ['Rotina de treinos', 'Corrida 5x/sem, musculação 2x'],
      ['Sono', '6h30 por noite'],
      ['Suplementos', 'Whey, cafeína pré-treino'],
      ['Patologias', 'Nenhuma relatada'],
      ['Medicamentos', ''],
    ],
  },
  {
    nome: 'Recordatório e preferências',
    completa: true,
    dica: 'Este recordatório pode virar o ponto de partida do plano alimentar.',
    campos: [
      ['Café da manhã', 'Pão francês, ovos mexidos, café'],
      ['Almoço', 'Arroz, feijão, frango grelhado, salada'],
      ['Lanche', 'Banana com aveia'],
      ['Jantar', 'Macarrão com carne moída'],
      ['Gosta de', 'Ovos, frango, frutas vermelhas'],
      ['Não come', 'Peixe, fígado'],
    ],
  },
  {
    nome: 'Antropometria',
    completa: false,
    dica: 'Protocolo Pollock 7 dobras. O cálculo exige todas as dobras do protocolo; não é executado nesta demonstração.',
    campos: [
      ['Peso (kg)', '78,4'],
      ['Altura (cm)', '178'],
      ['Peitoral (mm)', '9'],
      ['Abdominal (mm)', '18'],
      ['Cintura (cm)', '81'],
      ['Quadril (cm)', ''],
    ],
  },
  {
    nome: 'Exames',
    completa: false,
    pendente: true,
    dica: 'Bioquímicos com faixas de referência. Opcional nesta consulta.',
    campos: [
      ['Glicemia (mg/dL)', ''],
      ['Ferritina (ng/mL)', ''],
      ['Vitamina D (ng/mL)', ''],
      ['Hemoglobina (g/dL)', ''],
      ['Colesterol total', ''],
      ['TSH', ''],
    ],
  },
  {
    nome: 'Gasto energético',
    completa: false,
    dica: 'Escolha a fórmula e o fator de atividade.',
    campos: [
      ['Fórmula', 'Mifflin-St Jeor'],
      ['Fator de atividade', '1,725'],
      ['Gasto do treino (kcal)', '550'],
      ['Meta calórica', '2.850'],
      ['Proteína (g/kg)', '1,8'],
      ['Carboidrato (g/kg)', '5'],
    ],
  },
  {
    nome: 'Entrega',
    completa: false,
    dica: 'Revise, gere o PDF e envie ao paciente.',
    campos: [
      ['Plano', 'Pré-prova · v1'],
      ['Enviar por', 'Portal do paciente e WhatsApp'],
      ['Retorno em', '30 dias'],
      ['Orientações extras', 'Hidratação no treino longo'],
      ['PDF', 'Com a sua marca'],
      ['Observações', ''],
    ],
  },
];

export interface ItemRefeicao {
  alimento: string;
  medida: string;
  kcal: number;
  porcoes?: number;
}
export interface Refeicao {
  nome: string;
  hora: string;
  itens: ItemRefeicao[];
}

/** Exemplo de refeições revisadas, não uma importação automática de texto clínico. */
export const refeicoesDoRecordatorio: Refeicao[] = [
  {
    nome: 'Café da manhã',
    hora: '07:00',
    itens: [
      { alimento: 'Pão francês', medida: '1 unidade (50 g)', kcal: 150 },
      { alimento: 'Ovos mexidos', medida: '3 unidades', kcal: 210 },
      { alimento: 'Morango', medida: '1 xícara (150 g)', kcal: 48 },
      { alimento: 'Café sem açúcar', medida: '1 xícara', kcal: 4 },
    ],
  },
  {
    nome: 'Almoço',
    hora: '12:30',
    itens: [
      { alimento: 'Arroz branco', medida: '6 col. sopa (150 g)', kcal: 192 },
      { alimento: 'Feijão carioca', medida: '1 concha (100 g)', kcal: 76 },
      { alimento: 'Frango grelhado', medida: '150 g', kcal: 240 },
      { alimento: 'Salada de folhas + azeite', medida: '1 prato + 1 col.', kcal: 95 },
    ],
  },
  {
    nome: 'Lanche pré-treino',
    hora: '16:30',
    itens: [
      { alimento: 'Banana', medida: '1 unidade média', kcal: 90 },
      { alimento: 'Aveia em flocos', medida: '3 col. sopa (30 g)', kcal: 118 },
      { alimento: 'Whey protein', medida: '1 scoop (30 g)', kcal: 120 },
    ],
  },
  {
    nome: 'Jantar',
    hora: '20:00',
    itens: [
      { alimento: 'Macarrão integral', medida: '1,5 xícara (180 g)', kcal: 280 },
      { alimento: 'Carne moída magra', medida: '120 g', kcal: 230 },
      { alimento: 'Legumes refogados', medida: '1 xícara', kcal: 70 },
    ],
  },
];

export const META_KCAL = 2850;
