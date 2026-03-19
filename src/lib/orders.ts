import {
  CriticalitySettings,
  DEFAULT_CRITICALITY_SETTINGS,
} from "@/lib/criticality-settings";

export type PageKey =
  | "dashboard"
  | "kanban"
  | "lista"
  | "bloqueios"
  | "tecnologia";

export type Priority = "Normal" | "Alta" | "Critica";
export type HistoryType = "status" | "prazo" | "bloqueio";

export type OrderItem = {
  itemId: string;
  sku: string;
  referencia: string;
  descricao: string;
  quantidade: number;
  tecnologia: string;
  aplicacao: string;
  observacao: string;
};

export type HistoryItem = {
  id: string;
  tipoEvento: HistoryType;
  valorAnterior: string;
  valorNovo: string;
  dataEvento: string;
  observacao: string;
  autor: string;
  origem: "sistema" | "operacao" | "vista";
};

export type Order = {
  id: string;
  numeroPedido: string;
  cliente: string;
  loja: string;
  dataPedido: string;
  dataLimiteVista: string;
  dataLimiteOd: string;
  dataLimiteAtual: string;
  statusKanban: string;
  posicaoFila: number;
  prioridade: Priority;
  bloqueado: boolean;
  motivoBloqueio: string;
  observacaoVista: string;
  observacaoOd: string;
  tecnologiaPrincipal: string;
  tecnologiasEnvolvidas: string[];
  qtdTotalItens: number;
  qtdTotalPecas: number;
  valorPedido: number;
  margemPedido: number;
  atrasado: boolean;
  diasRestantes: number;
  critico: boolean;
  criticidadeScore: number;
  criticidadeMotivos: string[];
  itens: OrderItem[];
  historico: HistoryItem[];
};

export const STAGES = [
  "Pedido Recebido",
  "Aguardando Aprovacao VISTA",
  "Planejamento de Producao",
  "Pronto para Producao",
  "Em Producao",
  "Producao Concluida",
] as const;

function toDateText(daysFromNow: number) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return d.toISOString().slice(0, 10);
}

export function calcDiffDays(dateText: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(dateText);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

export function evaluateCriticality(
  order: Order,
  settings: CriticalitySettings = DEFAULT_CRITICALITY_SETTINGS,
) {
  let score = 0;
  const motivos: string[] = [];

  if (order.atrasado) {
    score += settings.weightLate;
    motivos.push("Pedido atrasado");
  }
  if (order.diasRestantes === 0) {
    score += settings.weightDueToday;
    motivos.push("Vence hoje");
  }
  if (order.diasRestantes > 0 && order.diasRestantes <= settings.dueSoonDays) {
    score += settings.weightDueSoon;
    motivos.push(`Vence em ate ${settings.dueSoonDays} dias`);
  }
  if (order.bloqueado && order.diasRestantes <= settings.blockedWindowDays) {
    score += settings.weightBlockedNearDue;
    motivos.push("Bloqueado com prazo curto");
  }
  if (
    order.prioridade !== "Normal" &&
    order.diasRestantes <= settings.highPriorityWindowDays
  ) {
    score += settings.weightHighPriorityNearDue;
    motivos.push("Alta prioridade com prazo curto");
  }

  const uniqueMotivos = [...new Set(motivos)];
  const critico = score >= settings.criticalScoreThreshold;
  return { score, critico, motivos: uniqueMotivos };
}

export function withDerivedFields(
  order: Order,
  settings: CriticalitySettings = DEFAULT_CRITICALITY_SETTINGS,
) {
  const diasRestantes = calcDiffDays(order.dataLimiteAtual);
  const next: Order = {
    ...order,
    diasRestantes,
    atrasado: diasRestantes < 0,
  };
  const analysis = evaluateCriticality(next, settings);
  next.critico = analysis.critico;
  next.criticidadeScore = analysis.score;
  next.criticidadeMotivos = analysis.motivos;
  return next;
}

export function calcCritical(
  order: Order,
  settings: CriticalitySettings = DEFAULT_CRITICALITY_SETTINGS,
) {
  return evaluateCriticality(order, settings).critico;
}

export function createHistoryEvent(
  partial: Pick<HistoryItem, "tipoEvento" | "valorAnterior" | "valorNovo" | "observacao"> &
    Partial<Pick<HistoryItem, "autor" | "origem" | "dataEvento" | "id">>,
): HistoryItem {
  return {
    id: partial.id ?? `h-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    tipoEvento: partial.tipoEvento,
    valorAnterior: partial.valorAnterior,
    valorNovo: partial.valorNovo,
    observacao: partial.observacao,
    autor: partial.autor ?? "Operacao",
    origem: partial.origem ?? "operacao",
    dataEvento: partial.dataEvento ?? new Date().toISOString(),
  };
}

function makeOrder(
  number: number,
  loja: string,
  tech: string,
  status: string,
  prioridade: Priority,
  qtdPecas: number,
  days: number,
  bloqueado: boolean,
): Order {
  const date = new Date().toISOString().slice(0, 10);
  const prazo = toDateText(days);
  const itemA: OrderItem = {
    itemId: `${number}-1`,
    sku: `SKU-${number}-A`,
    referencia: `REF-${number}-A`,
    descricao: "Camiseta Premium",
    quantidade: Math.floor(qtdPecas * 0.6),
    tecnologia: tech === "Misto" ? "Bordado" : tech,
    aplicacao: "Frente",
    observacao: "Conferir cor final",
  };
  const itemB: OrderItem = {
    itemId: `${number}-2`,
    sku: `SKU-${number}-B`,
    referencia: `REF-${number}-B`,
    descricao: "Moletom Essential",
    quantidade: Math.ceil(qtdPecas * 0.4),
    tecnologia: tech === "Misto" ? "DTF" : tech,
    aplicacao: "Costas",
    observacao: "Ajustar acabamento",
  };
  const tecnologias = [...new Set([itemA.tecnologia, itemB.tecnologia])];
  const atrasado = days < 0;
  const base: Order = {
    id: `ord-${number}`,
    numeroPedido: `VISTA-${number}`,
    cliente: `Cliente ${number}`,
    loja,
    dataPedido: date,
    dataLimiteVista: prazo,
    dataLimiteOd: prazo,
    dataLimiteAtual: prazo,
    statusKanban: status,
    posicaoFila: 0,
    prioridade,
    bloqueado,
    motivoBloqueio: bloqueado ? "Aguardando aprovacao de arte" : "",
    observacaoVista: "Pedido estrategico com margem alta",
    observacaoOd: bloqueado
      ? "Dependendo de retorno comercial"
      : "Fluxo normal",
    tecnologiaPrincipal: tech,
    tecnologiasEnvolvidas: tecnologias,
    qtdTotalItens: 2,
    qtdTotalPecas: qtdPecas,
    valorPedido: qtdPecas * 23,
    margemPedido: 0.41,
    atrasado,
    diasRestantes: days,
    critico: false,
    criticidadeScore: 0,
    criticidadeMotivos: [],
    itens: [itemA, itemB],
    historico: [createHistoryEvent({
      tipoEvento: "status",
      valorAnterior: "Pedido Recebido",
      valorNovo: status,
      observacao: "Atualizacao inicial",
      origem: "sistema",
      autor: "Sistema",
    })],
  };
  return withDerivedFields(base);
}

export function seedOrders(
  settings: CriticalitySettings = DEFAULT_CRITICALITY_SETTINGS,
): Order[] {
  return normalizeQueue([
    makeOrder(
      1011,
      "LJ-Floripa",
      "Bordado",
      "Planejamento de Producao",
      "Alta",
      220,
      2,
      false,
    ),
    makeOrder(1012, "Outlet SP", "DTF", "Pedido Recebido", "Normal", 150, 5, false),
    makeOrder(
      1013,
      "LJ-Curitiba",
      "OD / DTG",
      "Aguardando Aprovacao VISTA",
      "Critica",
      480,
      -1,
      true,
    ),
    makeOrder(
      1014,
      "LJ-Campinas",
      "Bordado",
      "Em Producao",
      "Alta",
      320,
      0,
      false,
    ),
    makeOrder(
      1015,
      "LJ-Rio Sul",
      "Misto",
      "Pronto para Producao",
      "Critica",
      510,
      1,
      true,
    ),
    makeOrder(
      1016,
      "LJ-Brasilia",
      "DTF",
      "Planejamento de Producao",
      "Normal",
      90,
      7,
      false,
    ),
    makeOrder(
      1017,
      "LJ-Santos",
      "OD / DTG",
      "Pedido Recebido",
      "Alta",
      210,
      3,
      false,
    ),
    makeOrder(
      1018,
      "LJ-BH",
      "Bordado",
      "Pronto para Producao",
      "Normal",
      130,
      4,
      false,
    ),
    makeOrder(1019, "LJ-Porto", "DTF", "Em Producao", "Critica", 410, -2, true),
    makeOrder(
      1020,
      "LJ-Sao Jose",
      "Misto",
      "Aguardando Aprovacao VISTA",
      "Alta",
      275,
      1,
      false,
    ),
  ]).map((o) => withDerivedFields(o, settings));
}

export function normalizeQueue(list: Order[]) {
  const byStage = new Map<string, Order[]>();
  for (const order of list) {
    const arr = byStage.get(order.statusKanban) ?? [];
    arr.push(order);
    byStage.set(order.statusKanban, arr);
  }
  for (const stageOrders of byStage.values()) {
    stageOrders.forEach((order, idx) => {
      order.posicaoFila = idx + 1;
    });
  }
  return list;
}

export function getStageItems(list: Order[], stage: string) {
  return list
    .filter((o) => o.statusKanban === stage)
    .sort((a, b) => a.posicaoFila - b.posicaoFila);
}

export function daysLabel(days: number) {
  if (days < 0) return `${Math.abs(days)}d atrasado`;
  if (days === 0) return "Vence hoje";
  if (days === 1) return "Vence amanha";
  return `Vence em ${days}d`;
}

export function sum(list: Order[], key: keyof Order) {
  return list.reduce((acc, item) => acc + Number(item[key] ?? 0), 0);
}

export function groupCount<T>(list: T[], keyFn: (item: T) => string) {
  return list.reduce(
    (acc, item) => {
      const key = keyFn(item);
      acc[key] = (acc[key] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );
}
