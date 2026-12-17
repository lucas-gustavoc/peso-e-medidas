import type { MetricCategory, PeriodFilter, ThemePreference } from '../domain/models';

/**
 * Textos centralizados da interface (PT-BR).
 * Mantidos em um único lugar para facilitar a internacionalização futura.
 */
export const ptBR = {
  nav: {
    evolution: 'Evolução',
    compare: 'Comparar',
    history: 'Histórico',
    settings: 'Ajustes',
    newEntry: 'Novo registro',
  },
  categories: {
    weight: 'Peso',
    circumference: 'Circunferências',
    body_composition: 'Composição corporal',
    custom: 'Outras',
  } satisfies Record<MetricCategory, string>,
  periods: {
    '7d': '7 dias',
    '30d': '30 dias',
    '90d': '90 dias',
    '1y': '1 ano',
    all: 'Tudo',
  } satisfies Record<PeriodFilter, string>,
  periodsShort: {
    '7d': '7d',
    '30d': '30d',
    '90d': '90d',
    '1y': '1a',
    all: 'Tudo',
  } satisfies Record<PeriodFilter, string>,
  themes: {
    system: 'Sistema',
    light: 'Claro',
    dark: 'Escuro',
  } satisfies Record<ThemePreference, string>,
  summary: {
    latest: 'Último valor',
    delta: 'Variação no período',
    min: 'Mínimo',
    max: 'Máximo',
    average: 'Média',
  },
  common: {
    save: 'Salvar',
    cancel: 'Cancelar',
    close: 'Fechar',
    edit: 'Editar',
    delete: 'Excluir',
    undo: 'Desfazer',
    note: 'Observação',
    notePlaceholder: 'Ex.: em jejum, pós-treino, semana de viagem…',
    dateTime: 'Data e hora',
    trend: 'Tendência',
    loading: 'Carregando…',
  },
  messages: {
    entrySaved: (count: number) => (count === 1 ? 'Registro salvo' : `${count} medidas salvas`),
    entryUpdated: 'Registro atualizado',
    entryDeleted: 'Registro excluído',
    invalidNumber: 'Informe um número positivo válido',
    futureDate: 'A data não pode estar no futuro',
    invalidDate: 'Informe uma data válida',
    emptyEntry: 'Preencha ao menos uma medida',
  },
} as const;

export type Strings = typeof ptBR;
export const t = ptBR;
