"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  closestCenter,
  DndContext,
  DragEndEvent,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { GripVertical, Search, X } from "lucide-react";
import {
  CriticalitySettings,
  DEFAULT_CRITICALITY_SETTINGS,
  normalizeCriticalitySettings,
} from "@/lib/criticality-settings";
import {
  canEditDueDate,
  canManageBlock,
  canManageCriticalitySettings,
  canMoveKanban,
  DEFAULT_USER_PROFILE,
  profileLabel,
  UserProfile,
  UserRole,
} from "@/lib/permissions";
import {
  calcDiffDays,
  createHistoryEvent,
  daysLabel,
  getStageItems,
  groupCount,
  Order,
  PageKey,
  STAGES,
  sum,
  withDerivedFields,
} from "@/lib/orders";

const NAV: Array<{ key: PageKey; label: string; subtitle: string }> = [
  {
    key: "dashboard",
    label: "Dashboard Geral",
    subtitle: "Visao executiva e operacional dos pedidos em aberto",
  },
  {
    key: "kanban",
    label: "Kanban Operacional",
    subtitle: "Organize e priorize os pedidos por etapa de producao",
  },
  {
    key: "lista",
    label: "Lista Tabular",
    subtitle: "Busca, filtros e ordenacao compacta dos pedidos",
  },
  {
    key: "bloqueios",
    label: "Bloqueios e Excecoes",
    subtitle: "Central de pedidos bloqueados e impactos de prazo",
  },
  {
    key: "tecnologia",
    label: "Planejamento por Tecnologia",
    subtitle: "Visao de volume e risco por linha produtiva",
  },
];

const BLOCK_REASONS = [
  "Aguardando aprovacao",
  "SKU incorreto",
  "Referencia antiga",
  "DTF indisponivel",
  "Bordado nao programado",
  "Problema de qualidade",
  "Duvida de aplicacao",
  "Insumo indisponivel",
  "Outro",
];

const DEFAULT_FILTERS = {
  q: "",
  tecnologia: "all",
  status: "all",
  bloqueio: "all",
  prioridade: "all",
  atraso: "all",
  critico: "all",
};

const PROFILE_STORAGE_KEY = "vista-user-profile-v1";

function priorityClass(priority: Order["prioridade"]) {
  if (priority === "Critica") return "bg-rose-100 text-rose-700";
  if (priority === "Alta") return "bg-amber-100 text-amber-700";
  return "bg-zinc-100 text-zinc-700";
}

function toNumber(value: string, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function Kpi({ label, value }: { label: string; value: number | string }) {
  return (
    <article className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-[0_8px_30px_rgba(27,22,19,0.06)]">
      <p className="text-xs font-semibold text-zinc-500">{label}</p>
      <p className="mt-1 text-3xl font-bold text-zinc-900">{value}</p>
    </article>
  );
}

function Panel({
  title,
  rows,
}: {
  title: string;
  rows: Array<{ left: string; right: string | number }>;
}) {
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-[0_8px_30px_rgba(27,22,19,0.06)]">
      <h4 className="mb-3 text-sm font-semibold text-zinc-900">{title}</h4>
      <div className="grid gap-2">
        {rows.map((row) => (
          <div
            key={`${row.left}-${row.right}`}
            className="flex items-center justify-between border-t border-zinc-100 pt-2 text-sm"
          >
            <span className="text-zinc-600">{row.left}</span>
            <span className="font-semibold text-zinc-800">{row.right}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function StageColumn({
  id,
  title,
  totalPecas,
  children,
}: {
  id: string;
  title: string;
  totalPecas: number;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <section className="w-[310px] min-w-[310px] rounded-2xl border border-zinc-200 bg-zinc-50/70 p-3">
      <header className="mb-3 flex items-center justify-between">
        <p className="text-sm font-semibold text-zinc-800">{title}</p>
        <p className="text-xs text-zinc-500">{totalPecas} pecas</p>
      </header>
      <div
        ref={setNodeRef}
        className={`grid min-h-[540px] gap-2 rounded-xl p-1 transition ${
          isOver ? "bg-rose-50" : ""
        }`}
      >
        {children}
      </div>
    </section>
  );
}

function SortableOrderCard({
  order,
  onOpen,
  onEditDate,
  canEdit,
}: {
  order: Order;
  onOpen: (id: string) => void;
  onEditDate: (id: string) => void;
  canEdit: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: order.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <article
      ref={setNodeRef}
      style={style}
      className={`rounded-xl border bg-white p-3 shadow-sm transition ${
        order.bloqueado ? "border-rose-300" : "border-zinc-200"
      } ${isDragging ? "opacity-50" : ""}`}
      onClick={() => onOpen(order.id)}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="font-semibold text-zinc-900">{order.numeroPedido}</p>
        <span
          className={`rounded-full px-2 py-1 text-xs font-semibold ${priorityClass(order.prioridade)}`}
        >
          {order.prioridade}
        </span>
      </div>
      <p className="mb-2 text-xs text-zinc-500">
        {order.cliente} / {order.loja}
      </p>
      <div className="mb-2 flex items-center justify-between text-sm">
        <span>{order.qtdTotalPecas} pecas</span>
        <span className={order.atrasado ? "font-semibold text-rose-700" : "text-zinc-600"}>
          {daysLabel(order.diasRestantes)}
        </span>
      </div>
      <div className="mb-2 flex items-center justify-between text-xs">
        <span
          className={`rounded-full px-2 py-0.5 font-semibold ${
            order.critico ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700"
          }`}
        >
          {order.critico ? "Critico" : "Controlado"}
        </span>
        <span className="text-zinc-500">Risco {order.criticidadeScore}</span>
      </div>
      <div className="mb-2 flex flex-wrap gap-1">
        {order.tecnologiasEnvolvidas.map((tech) => (
          <span
            key={`${order.id}-${tech}`}
            className="rounded-full border border-zinc-200 bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-700"
          >
            {tech}
          </span>
        ))}
        {order.bloqueado ? (
          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
            BLOQUEADO
          </span>
        ) : null}
      </div>
      <div className="flex items-center justify-between">
        <p className="text-xs text-zinc-500">Fila #{order.posicaoFila}</p>
        <button
          type="button"
          className={`rounded-lg border px-2 py-1 text-xs font-medium ${
            canEdit
              ? "border-zinc-200 text-zinc-700 hover:bg-zinc-100"
              : "border-zinc-100 text-zinc-400"
          }`}
          onClick={(e) => {
            e.stopPropagation();
            if (!canEdit) return;
            onEditDate(order.id);
          }}
          disabled={!canEdit}
        >
          Ajustar prazo
        </button>
      </div>
      <button
        type="button"
        className={`mt-2 inline-flex items-center gap-1 rounded-md px-1 text-xs ${
          canEdit
            ? "cursor-grab text-zinc-500 hover:text-zinc-700"
            : "cursor-not-allowed text-zinc-400"
        }`}
        {...attributes}
        {...listeners}
        onClick={(e) => e.stopPropagation()}
        disabled={!canEdit}
      >
        <GripVertical className="h-3.5 w-3.5" /> arrastar
      </button>
    </article>
  );
}

function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <article className="rounded-xl border border-zinc-200 bg-white p-2">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="font-medium text-zinc-800">{value}</p>
    </article>
  );
}

export default function HomePage() {
  const [page, setPage] = useState<PageKey>("dashboard");
  const [orders, setOrders] = useState<Order[]>([]);
  const [settings, setSettings] = useState<CriticalitySettings>(
    DEFAULT_CRITICALITY_SETTINGS,
  );
  const [settingsDraft, setSettingsDraft] = useState<CriticalitySettings>(
    DEFAULT_CRITICALITY_SETTINGS,
  );
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [lastSavedAt, setLastSavedAt] = useState<string>("");
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsError, setSettingsError] = useState("");
  const [sourceKind, setSourceKind] = useState("file");
  const [userProfile, setUserProfile] = useState<UserProfile>(DEFAULT_USER_PROFILE);
  const isReadyToPersist = useRef(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );
  const currentNav = NAV.find((n) => n.key === page) ?? NAV[0];

  useEffect(() => {
    let mounted = true;
    async function loadOrders() {
      try {
        setLoading(true);
        const [settingsResponse, ordersResponse] = await Promise.all([
          fetch("/api/settings", { cache: "no-store" }),
          fetch("/api/orders", { cache: "no-store" }),
        ]);
        if (!ordersResponse.ok) throw new Error("Falha ao carregar pedidos.");
        if (!settingsResponse.ok) throw new Error("Falha ao carregar configuracoes.");

        const settingsJson = (await settingsResponse.json()) as {
          settings: CriticalitySettings;
        };
        const settingsLoaded = normalizeCriticalitySettings(settingsJson.settings);
        const ordersJson = (await ordersResponse.json()) as {
          orders: Order[];
          source?: string;
        };
        const profileRaw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
        const profileParsed = profileRaw
          ? (JSON.parse(profileRaw) as UserProfile)
          : DEFAULT_USER_PROFILE;
        if (!mounted) return;
        setUserProfile(profileParsed);
        setSettings(settingsLoaded);
        setSettingsDraft(settingsLoaded);
        setSourceKind(ordersJson.source ?? "file");
        setOrders(ordersJson.orders.map((order) => withDerivedFields(order, settingsLoaded)));
        setLoadError("");
        isReadyToPersist.current = true;
      } catch {
        if (!mounted) return;
        setLoadError("Nao foi possivel carregar os pedidos da API.");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    loadOrders();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isReadyToPersist.current) return;
    const timeout = setTimeout(async () => {
      try {
        setSaving(true);
        setSaveError("");
        const response = await fetch("/api/orders", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orders }),
        });
        if (!response.ok) throw new Error("Falha ao salvar.");
        setLastSavedAt(new Date().toLocaleTimeString("pt-BR"));
      } catch {
        setSaveError("Erro ao sincronizar alteracoes com o backend.");
      } finally {
        setSaving(false);
      }
    }, 500);
    return () => clearTimeout(timeout);
  }, [orders]);

  useEffect(() => {
    if (!isReadyToPersist.current) return;
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(userProfile));
  }, [userProfile]);

  const techOptions = useMemo(
    () => Array.from(new Set(orders.flatMap((o) => o.tecnologiasEnvolvidas))),
    [orders],
  );

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (
        filters.tecnologia !== "all" &&
        !o.tecnologiasEnvolvidas.includes(filters.tecnologia)
      ) {
        return false;
      }
      if (filters.status !== "all" && o.statusKanban !== filters.status) return false;
      if (filters.bloqueio === "sim" && !o.bloqueado) return false;
      if (filters.bloqueio === "nao" && o.bloqueado) return false;
      if (filters.prioridade !== "all" && o.prioridade !== filters.prioridade) return false;
      if (filters.atraso === "sim" && !o.atrasado) return false;
      if (filters.atraso === "nao" && o.atrasado) return false;
      if (filters.critico === "sim" && !o.critico) return false;
      if (filters.critico === "nao" && o.critico) return false;

      if (!filters.q) return true;
      const line = `${o.numeroPedido} ${o.cliente} ${o.loja} ${o.itens
        .map((i) => `${i.sku} ${i.referencia}`)
        .join(" ")}`.toLowerCase();
      return line.includes(filters.q.toLowerCase());
    });
  }, [orders, filters]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) ?? null,
    [orders, selectedOrderId],
  );

  const dashboard = useMemo(() => {
    const list = filteredOrders;
    return {
      open: list.length,
      pieces: sum(list, "qtdTotalPecas"),
      late: list.filter((o) => o.atrasado).length,
      blocked: list.filter((o) => o.bloqueado).length,
      critical: list.filter((o) => o.critico).length,
      dueToday: list.filter((o) => o.diasRestantes === 0).length,
      due3d: list.filter((o) => o.diasRestantes > 0 && o.diasRestantes <= 3).length,
      byStatus: groupCount(list, (o) => o.statusKanban),
      byTech: groupCount(list, (o) => o.tecnologiaPrincipal),
      criticalOrders: [...list]
        .filter((o) => o.critico)
        .sort((a, b) => a.diasRestantes - b.diasRestantes)
        .slice(0, 6),
      blockedOrders: list.filter((o) => o.bloqueado).slice(0, 6),
    };
  }, [filteredOrders]);

  function updateOrder(orderId: string, updater: (order: Order) => Order) {
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        return withDerivedFields(updater(order), settings);
      }),
    );
  }

  function switchRole(role: UserRole) {
    const name =
      role === "vista"
        ? "Time VISTA"
        : role === "lideranca"
          ? "Lideranca Operacional"
          : "Operacao OD";
    setUserProfile({ role, name });
  }

  function editDueDate(orderId: string) {
    if (!canEditDueDate(userProfile.role)) {
      window.alert("Somente o perfil Operacao pode ajustar prazo.");
      return;
    }
    const order = orders.find((o) => o.id === orderId);
    if (!order) return;
    const value = window.prompt("Nova data limite (YYYY-MM-DD)", order.dataLimiteAtual);
    if (!value) return;

    updateOrder(orderId, (current) => {
      const dias = calcDiffDays(value);
      const historyEvent = createHistoryEvent({
        tipoEvento: "prazo",
        valorAnterior: current.dataLimiteAtual,
        valorNovo: value,
        observacao: "Ajuste manual no Kanban",
        autor: userProfile.name,
        origem: "operacao",
      });
      return {
        ...current,
        dataLimiteAtual: value,
        dataLimiteOd: value,
        diasRestantes: dias,
        atrasado: dias < 0,
        historico: [...current.historico, historyEvent],
      };
    });
  }

  function changeBlockStatus(orderId: string, shouldBlock: boolean, reason: string) {
    if (!canManageBlock(userProfile.role)) {
      window.alert("Somente o perfil Operacao pode alterar bloqueio.");
      return;
    }
    if (shouldBlock && !reason.trim()) {
      window.alert("Informe o motivo do bloqueio.");
      return;
    }

    updateOrder(orderId, (current) => {
      const historyEvent = createHistoryEvent({
        tipoEvento: "bloqueio",
        valorAnterior: current.bloqueado ? "Bloqueado" : "Livre",
        valorNovo: shouldBlock ? "Bloqueado" : "Livre",
        observacao: shouldBlock ? reason : "Bloqueio removido",
        autor: userProfile.name,
        origem: "operacao",
      });
      return {
        ...current,
        bloqueado: shouldBlock,
        motivoBloqueio: shouldBlock ? reason : "",
        historico: [...current.historico, historyEvent],
      };
    });
  }

  async function saveCriticalitySettings() {
    if (!canManageCriticalitySettings(userProfile.role)) {
      window.alert("Somente Operacao ou Lideranca podem alterar a regra de criticidade.");
      return;
    }
    try {
      setSettingsSaving(true);
      setSettingsError("");
      const normalized = normalizeCriticalitySettings(settingsDraft);
      const response = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings: normalized }),
      });
      if (!response.ok) throw new Error("Falha ao salvar configuracoes.");
      const json = (await response.json()) as { settings: CriticalitySettings };
      const nextSettings = normalizeCriticalitySettings(json.settings);
      setSettings(nextSettings);
      setSettingsDraft(nextSettings);
      setOrders((prev) => prev.map((order) => withDerivedFields(order, nextSettings)));
    } catch {
      setSettingsError("Nao foi possivel salvar as regras de criticidade.");
    } finally {
      setSettingsSaving(false);
    }
  }

  function onDragEnd(event: DragEndEvent) {
    if (!canMoveKanban(userProfile.role)) {
      window.alert("Somente o perfil Operacao pode mover pedidos no Kanban.");
      return;
    }
    const activeId = String(event.active.id);
    const overId = event.over ? String(event.over.id) : null;
    if (!overId) return;

    setOrders((prev) => {
      const activeOrder = prev.find((o) => o.id === activeId);
      if (!activeOrder) return prev;

      const sourceStage = activeOrder.statusKanban;
      const overOrder = prev.find((o) => o.id === overId);
      const targetStage = STAGES.includes(overId as (typeof STAGES)[number])
        ? overId
        : overOrder?.statusKanban;
      if (!targetStage) return prev;

      const next = [...prev];
      if (sourceStage === targetStage) {
        const stageItems = getStageItems(next, sourceStage);
        const oldIdx = stageItems.findIndex((o) => o.id === activeId);
        const newIdx = stageItems.findIndex((o) => o.id === overId);
        if (oldIdx < 0 || newIdx < 0 || oldIdx === newIdx) return next;

        const moved = arrayMove(stageItems, oldIdx, newIdx);
        moved.forEach((item, idx) => {
          const t = next.find((o) => o.id === item.id);
          if (t) t.posicaoFila = idx + 1;
        });
        return next;
      }

      const sourceItems = getStageItems(next, sourceStage);
      const targetItems = getStageItems(next, targetStage);
      const moving = sourceItems.find((o) => o.id === activeId);
      if (!moving) return next;

      const sourceRemaining = sourceItems.filter((o) => o.id !== activeId);
      const targetInsertIndex = targetItems.findIndex((o) => o.id === overId);
      const insertAt = targetInsertIndex >= 0 ? targetInsertIndex : targetItems.length;
      const targetUpdated = [...targetItems];
      targetUpdated.splice(insertAt, 0, moving);

      const updated = next.map((o) => {
        if (o.id !== moving.id) return o;
        const historyEvent = createHistoryEvent({
          tipoEvento: "status",
          valorAnterior: sourceStage,
          valorNovo: targetStage,
          observacao: "Movimento manual no Kanban",
          autor: userProfile.name,
          origem: "operacao",
        });
        return {
          ...o,
          statusKanban: targetStage,
          historico: [...o.historico, historyEvent],
        };
      });

      sourceRemaining.forEach((item, idx) => {
        const target = updated.find((o) => o.id === item.id);
        if (target) target.posicaoFila = idx + 1;
      });
      targetUpdated.forEach((item, idx) => {
        const target = updated.find((o) => o.id === item.id);
        if (target) target.posicaoFila = idx + 1;
      });

      return updated;
    });
  }

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#f4f3f1]">
        <p className="text-sm text-zinc-600">Carregando pedidos...</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#f4f3f1] px-6 text-center">
        <div>
          <p className="text-sm font-semibold text-rose-700">{loadError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-3 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm"
          >
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f3f1] text-zinc-900">
      <div className="mx-auto grid min-h-screen max-w-[1700px] grid-cols-1 lg:grid-cols-[260px_1fr]">
        <aside className="border-b border-zinc-200 bg-white/75 p-4 backdrop-blur lg:border-r lg:border-b-0">
          <div className="mb-5 flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-rose-300 to-rose-600" />
            <div>
              <p className="font-semibold">VISTA Ops</p>
              <p className="text-xs text-zinc-500">Control Tower</p>
            </div>
          </div>
          <nav className="grid gap-2">
            {NAV.map((item) => (
              <button
                key={item.key}
                type="button"
                className={`rounded-xl border px-3 py-2 text-left text-sm font-semibold transition ${
                  page === item.key
                    ? "border-zinc-200 bg-white text-zinc-900 shadow-sm"
                    : "border-transparent text-zinc-500 hover:border-zinc-200 hover:bg-white/50"
                }`}
                onClick={() => setPage(item.key)}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </aside>

        <main className="grid grid-rows-[auto_auto_1fr] gap-3 p-4">
          <header className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-[0_8px_30px_rgba(27,22,19,0.06)]">
            <div className="flex flex-col justify-between gap-3 xl:flex-row xl:items-center">
              <div>
                <h1 className="text-xl font-bold">{currentNav.label}</h1>
                <p className="text-sm text-zinc-500">{currentNav.subtitle}</p>
                <p className="mt-1 text-xs text-zinc-500">
                  {saving ? "Salvando alteracoes..." : "Sincronizado"}
                  {lastSavedAt ? ` as ${lastSavedAt}` : ""}
                </p>
                <p className="text-xs text-zinc-500">
                  Perfil ativo: <strong>{profileLabel(userProfile.role)}</strong> | Fonte:{" "}
                  <strong>{sourceKind}</strong>
                </p>
                {saveError ? <p className="text-xs text-rose-700">{saveError}</p> : null}
                {settingsSaving ? (
                  <p className="text-xs text-zinc-500">Atualizando regra de criticidade...</p>
                ) : null}
                {settingsError ? <p className="text-xs text-rose-700">{settingsError}</p> : null}
              </div>
              <div className="flex flex-col gap-2">
                <select
                  className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
                  value={userProfile.role}
                  onChange={(e) => switchRole(e.target.value as UserRole)}
                >
                  <option value="operacao">Perfil: Operacao / OD</option>
                  <option value="vista">Perfil: Time VISTA</option>
                  <option value="lideranca">Perfil: Lideranca</option>
                </select>
                <label className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2">
                  <Search className="h-4 w-4 text-zinc-500" />
                  <input
                    value={filters.q}
                    onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
                    className="w-[320px] max-w-[60vw] bg-transparent text-sm outline-none"
                    placeholder="Buscar pedido, cliente, loja, SKU..."
                  />
                </label>
              </div>
            </div>
          </header>

          <section className="flex flex-wrap gap-2">
            <select
              className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm"
              value={filters.tecnologia}
              onChange={(e) => setFilters((f) => ({ ...f, tecnologia: e.target.value }))}
            >
              <option value="all">Tecnologia: Todos</option>
              {techOptions.map((tech) => (
                <option key={tech} value={tech}>
                  Tecnologia: {tech}
                </option>
              ))}
            </select>
            <select
              className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm"
              value={filters.status}
              onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
            >
              <option value="all">Status: Todos</option>
              {STAGES.map((s) => (
                <option key={s} value={s}>
                  Status: {s}
                </option>
              ))}
            </select>
            <select
              className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm"
              value={filters.bloqueio}
              onChange={(e) => setFilters((f) => ({ ...f, bloqueio: e.target.value }))}
            >
              <option value="all">Bloqueio: Todos</option>
              <option value="sim">Bloqueio: Sim</option>
              <option value="nao">Bloqueio: Nao</option>
            </select>
            <select
              className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm"
              value={filters.prioridade}
              onChange={(e) => setFilters((f) => ({ ...f, prioridade: e.target.value }))}
            >
              <option value="all">Prioridade: Todas</option>
              <option value="Normal">Prioridade: Normal</option>
              <option value="Alta">Prioridade: Alta</option>
              <option value="Critica">Prioridade: Critica</option>
            </select>
            <select
              className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm"
              value={filters.atraso}
              onChange={(e) => setFilters((f) => ({ ...f, atraso: e.target.value }))}
            >
              <option value="all">Atraso: Todos</option>
              <option value="sim">Atraso: Sim</option>
              <option value="nao">Atraso: Nao</option>
            </select>
            <select
              className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm"
              value={filters.critico}
              onChange={(e) => setFilters((f) => ({ ...f, critico: e.target.value }))}
            >
              <option value="all">Criticidade: Todos</option>
              <option value="sim">Criticidade: Critico</option>
              <option value="nao">Criticidade: Nao critico</option>
            </select>
          </section>

          <section className="min-h-0">
            {page === "dashboard" ? (
              <div className="grid gap-3">
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  <Kpi label="Pedidos em aberto" value={dashboard.open} />
                  <Kpi label="Pecas em aberto" value={dashboard.pieces} />
                  <Kpi label="Pedidos atrasados" value={dashboard.late} />
                  <Kpi label="Pedidos criticos" value={dashboard.critical} />
                </div>
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  <Kpi label="Pedidos bloqueados" value={dashboard.blocked} />
                  <Kpi label="Vencem hoje" value={dashboard.dueToday} />
                  <Kpi label="Vencem em 3 dias" value={dashboard.due3d} />
                  <Kpi label="Tecnologias ativas" value={Object.keys(dashboard.byTech).length} />
                </div>
                <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-[0_8px_30px_rgba(27,22,19,0.06)]">
                  <div className="mb-3 flex items-center justify-between">
                    <h4 className="text-sm font-semibold text-zinc-900">Regra de Criticidade</h4>
                    <button
                      type="button"
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                        canManageCriticalitySettings(userProfile.role)
                          ? "bg-zinc-900 text-white hover:bg-zinc-800"
                          : "bg-zinc-200 text-zinc-500"
                      }`}
                      onClick={saveCriticalitySettings}
                      disabled={!canManageCriticalitySettings(userProfile.role)}
                    >
                      Salvar regra
                    </button>
                  </div>
                  <div className="grid gap-2 text-sm md:grid-cols-3 xl:grid-cols-5">
                    <label className="grid gap-1">
                      <span className="text-xs text-zinc-500">Score critico</span>
                      <input
                        type="number"
                        min={1}
                        className="rounded-lg border border-zinc-200 px-2 py-1.5"
                        value={settingsDraft.criticalScoreThreshold}
                        onChange={(e) =>
                          setSettingsDraft((prev) => ({
                            ...prev,
                            criticalScoreThreshold: toNumber(
                              e.target.value,
                              prev.criticalScoreThreshold,
                            ),
                          }))
                        }
                      />
                    </label>
                    <label className="grid gap-1">
                      <span className="text-xs text-zinc-500">Dias em breve</span>
                      <input
                        type="number"
                        min={1}
                        className="rounded-lg border border-zinc-200 px-2 py-1.5"
                        value={settingsDraft.dueSoonDays}
                        onChange={(e) =>
                          setSettingsDraft((prev) => ({
                            ...prev,
                            dueSoonDays: toNumber(e.target.value, prev.dueSoonDays),
                          }))
                        }
                      />
                    </label>
                    <label className="grid gap-1">
                      <span className="text-xs text-zinc-500">Janela bloqueio</span>
                      <input
                        type="number"
                        min={0}
                        className="rounded-lg border border-zinc-200 px-2 py-1.5"
                        value={settingsDraft.blockedWindowDays}
                        onChange={(e) =>
                          setSettingsDraft((prev) => ({
                            ...prev,
                            blockedWindowDays: toNumber(
                              e.target.value,
                              prev.blockedWindowDays,
                            ),
                          }))
                        }
                      />
                    </label>
                    <label className="grid gap-1">
                      <span className="text-xs text-zinc-500">Janela prioridade</span>
                      <input
                        type="number"
                        min={0}
                        className="rounded-lg border border-zinc-200 px-2 py-1.5"
                        value={settingsDraft.highPriorityWindowDays}
                        onChange={(e) =>
                          setSettingsDraft((prev) => ({
                            ...prev,
                            highPriorityWindowDays: toNumber(
                              e.target.value,
                              prev.highPriorityWindowDays,
                            ),
                          }))
                        }
                      />
                    </label>
                    <label className="grid gap-1">
                      <span className="text-xs text-zinc-500">Peso atraso</span>
                      <input
                        type="number"
                        min={1}
                        className="rounded-lg border border-zinc-200 px-2 py-1.5"
                        value={settingsDraft.weightLate}
                        onChange={(e) =>
                          setSettingsDraft((prev) => ({
                            ...prev,
                            weightLate: toNumber(e.target.value, prev.weightLate),
                          }))
                        }
                      />
                    </label>
                  </div>
                  <div className="mt-2 grid gap-2 text-sm md:grid-cols-4">
                    <label className="grid gap-1">
                      <span className="text-xs text-zinc-500">Peso vence hoje</span>
                      <input
                        type="number"
                        min={0}
                        className="rounded-lg border border-zinc-200 px-2 py-1.5"
                        value={settingsDraft.weightDueToday}
                        onChange={(e) =>
                          setSettingsDraft((prev) => ({
                            ...prev,
                            weightDueToday: toNumber(e.target.value, prev.weightDueToday),
                          }))
                        }
                      />
                    </label>
                    <label className="grid gap-1">
                      <span className="text-xs text-zinc-500">Peso vence em breve</span>
                      <input
                        type="number"
                        min={0}
                        className="rounded-lg border border-zinc-200 px-2 py-1.5"
                        value={settingsDraft.weightDueSoon}
                        onChange={(e) =>
                          setSettingsDraft((prev) => ({
                            ...prev,
                            weightDueSoon: toNumber(e.target.value, prev.weightDueSoon),
                          }))
                        }
                      />
                    </label>
                    <label className="grid gap-1">
                      <span className="text-xs text-zinc-500">Peso bloqueio</span>
                      <input
                        type="number"
                        min={0}
                        className="rounded-lg border border-zinc-200 px-2 py-1.5"
                        value={settingsDraft.weightBlockedNearDue}
                        onChange={(e) =>
                          setSettingsDraft((prev) => ({
                            ...prev,
                            weightBlockedNearDue: toNumber(
                              e.target.value,
                              prev.weightBlockedNearDue,
                            ),
                          }))
                        }
                      />
                    </label>
                    <label className="grid gap-1">
                      <span className="text-xs text-zinc-500">Peso alta prioridade</span>
                      <input
                        type="number"
                        min={0}
                        className="rounded-lg border border-zinc-200 px-2 py-1.5"
                        value={settingsDraft.weightHighPriorityNearDue}
                        onChange={(e) =>
                          setSettingsDraft((prev) => ({
                            ...prev,
                            weightHighPriorityNearDue: toNumber(
                              e.target.value,
                              prev.weightHighPriorityNearDue,
                            ),
                          }))
                        }
                      />
                    </label>
                  </div>
                  <p className="mt-2 text-xs text-zinc-500">
                    Regra ativa: score critico maior ou igual a{" "}
                    <strong>{settings.criticalScoreThreshold}</strong>.
                  </p>
                  {!canManageCriticalitySettings(userProfile.role) ? (
                    <p className="mt-1 text-xs text-zinc-500">
                      Ajustes de criticidade disponiveis apenas para Operacao e Lideranca.
                    </p>
                  ) : null}
                </section>
                <div className="grid gap-3 xl:grid-cols-2">
                  <Panel
                    title="Fila por Status"
                    rows={Object.entries(dashboard.byStatus).map(([k, v]) => ({
                      left: k,
                      right: `${v} pedidos`,
                    }))}
                  />
                  <Panel
                    title="Fila por Tecnologia"
                    rows={Object.entries(dashboard.byTech).map(([k, v]) => ({
                      left: k,
                      right: `${v} pedidos`,
                    }))}
                  />
                </div>
                <div className="grid gap-3 xl:grid-cols-2">
                  <Panel
                    title="Pedidos Mais Criticos"
                    rows={dashboard.criticalOrders.map((o) => ({
                      left: `${o.numeroPedido} - ${o.loja}`,
                      right: daysLabel(o.diasRestantes),
                    }))}
                  />
                  <Panel
                    title="Bloqueios Urgentes"
                    rows={dashboard.blockedOrders.map((o) => ({
                      left: `${o.numeroPedido} - ${o.loja}`,
                      right: o.motivoBloqueio || "Sem motivo",
                    }))}
                  />
                </div>
              </div>
            ) : null}

            {page === "kanban" ? (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={onDragEnd}
              >
                <div className="flex gap-3 overflow-auto pb-3">
                  {STAGES.map((stage) => {
                    const stageOrders = getStageItems(filteredOrders, stage);
                    return (
                      <SortableContext
                        key={stage}
                        id={stage}
                        items={stageOrders.map((o) => o.id)}
                        strategy={verticalListSortingStrategy}
                      >
                        <StageColumn
                          id={stage}
                          title={`${stage} (${stageOrders.length})`}
                          totalPecas={sum(stageOrders, "qtdTotalPecas")}
                        >
                          {stageOrders.map((order) => (
                            <SortableOrderCard
                              key={order.id}
                              order={order}
                              onOpen={setSelectedOrderId}
                              onEditDate={editDueDate}
                              canEdit={canMoveKanban(userProfile.role)}
                            />
                          ))}
                        </StageColumn>
                      </SortableContext>
                    );
                  })}
                </div>
              </DndContext>
            ) : null}

            {page === "lista" ? (
              <div className="overflow-auto rounded-2xl border border-zinc-200 bg-white shadow-[0_8px_30px_rgba(27,22,19,0.06)]">
                <table className="w-full min-w-[1100px]">
                  <thead className="bg-zinc-50 text-left text-xs uppercase tracking-wide text-zinc-500">
                    <tr>
                      <th className="p-3">Pedido</th>
                      <th className="p-3">Cliente/Loja</th>
                      <th className="p-3">Tecnologia</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Pecas</th>
                      <th className="p-3">Prazo</th>
                      <th className="p-3">Prioridade</th>
                      <th className="p-3">Risco</th>
                      <th className="p-3">Bloqueio</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...filteredOrders]
                      .sort((a, b) => a.diasRestantes - b.diasRestantes)
                      .map((o) => (
                        <tr
                          key={o.id}
                          className="cursor-pointer border-t border-zinc-100 text-sm hover:bg-zinc-50"
                          onClick={() => setSelectedOrderId(o.id)}
                        >
                          <td className="p-3 font-semibold">{o.numeroPedido}</td>
                          <td className="p-3">
                            {o.cliente} / {o.loja}
                          </td>
                          <td className="p-3">{o.tecnologiaPrincipal}</td>
                          <td className="p-3">{o.statusKanban}</td>
                          <td className="p-3">{o.qtdTotalPecas}</td>
                          <td className={`p-3 ${o.atrasado ? "font-semibold text-rose-700" : ""}`}>
                            {daysLabel(o.diasRestantes)}
                          </td>
                          <td className="p-3">{o.prioridade}</td>
                          <td className="p-3">{o.criticidadeScore}</td>
                          <td className="p-3">{o.bloqueado ? "Sim" : "Nao"}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            {page === "bloqueios" ? (
              <Panel
                title="Pedidos Bloqueados"
                rows={filteredOrders
                  .filter((o) => o.bloqueado)
                  .sort((a, b) => a.diasRestantes - b.diasRestantes)
                  .map((o) => ({
                    left: `${o.numeroPedido} - ${o.loja} - ${
                      o.motivoBloqueio || "Sem motivo"
                    }`,
                    right: `${o.prioridade} | ${daysLabel(o.diasRestantes)}`,
                  }))}
              />
            ) : null}

            {page === "tecnologia" ? (
              <div className="grid gap-3">
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  {["Bordado", "DTF", "OD / DTG", "Misto"].map((tech) => {
                    const techList = filteredOrders.filter(
                      (o) =>
                        o.tecnologiaPrincipal === tech ||
                        o.tecnologiasEnvolvidas.includes(tech),
                    );
                    return <Kpi key={tech} label={tech} value={`${techList.length} pedidos`} />;
                  })}
                </div>
                <div className="grid gap-3 xl:grid-cols-2">
                  {["Bordado", "DTF", "OD / DTG", "Misto"].map((tech) => {
                    const techList = filteredOrders.filter(
                      (o) =>
                        o.tecnologiaPrincipal === tech ||
                        o.tecnologiasEnvolvidas.includes(tech),
                    );
                    return (
                      <Panel
                        key={tech}
                        title={tech}
                        rows={[
                          { left: "Pedidos em aberto", right: techList.length },
                          { left: "Pecas", right: sum(techList, "qtdTotalPecas") },
                          {
                            left: "Pedidos criticos",
                            right: techList.filter((o) => o.critico).length,
                          },
                          {
                            left: "Atrasados",
                            right: techList.filter((o) => o.atrasado).length,
                          },
                          {
                            left: "Vencem hoje",
                            right: techList.filter((o) => o.diasRestantes === 0).length,
                          },
                          {
                            left: "Vencem em 3 dias",
                            right: techList.filter(
                              (o) => o.diasRestantes > 0 && o.diasRestantes <= 3,
                            ).length,
                          },
                        ]}
                      />
                    );
                  })}
                </div>
              </div>
            ) : null}
          </section>
        </main>
      </div>

      <aside
        className={`fixed top-0 right-0 h-screen w-full max-w-[780px] border-l border-zinc-200 bg-white shadow-[-14px_0_40px_rgba(20,18,16,0.08)] transition ${
          selectedOrder ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {selectedOrder ? (
          <OrderDetails
            key={selectedOrder.id}
            order={selectedOrder}
            onClose={() => setSelectedOrderId(null)}
            canManageBlock={canManageBlock(userProfile.role)}
            onChangeBlock={(blocked, reason) =>
              changeBlockStatus(selectedOrder.id, blocked, reason)
            }
          />
        ) : null}
      </aside>
    </div>
  );
}

function OrderDetails({
  order,
  onClose,
  canManageBlock,
  onChangeBlock,
}: {
  order: Order;
  onClose: () => void;
  canManageBlock: boolean;
  onChangeBlock: (blocked: boolean, reason: string) => void;
}) {
  const [reason, setReason] = useState(order.motivoBloqueio || BLOCK_REASONS[0]);

  return (
    <div className="h-full overflow-auto">
      <header className="sticky top-0 flex items-center justify-between border-b border-zinc-200 bg-white p-4">
        <div>
          <h3 className="font-semibold text-zinc-900">Detalhe do Pedido</h3>
          <p className="text-xs text-zinc-500">{order.numeroPedido}</p>
        </div>
        <button
          type="button"
          className="rounded-lg border border-zinc-200 p-2 text-zinc-600 hover:bg-zinc-100"
          onClick={onClose}
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="grid gap-3 p-4">
        <section className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3">
          <h4 className="mb-2 text-sm font-semibold">Resumo Operacional</h4>
          <div className="grid grid-cols-2 gap-2 text-sm xl:grid-cols-3">
            <DetailField label="Cliente" value={order.cliente} />
            <DetailField label="Loja" value={order.loja} />
            <DetailField label="Status" value={order.statusKanban} />
            <DetailField label="Prioridade" value={order.prioridade} />
            <DetailField label="Data limite VISTA" value={order.dataLimiteVista} />
            <DetailField label="Data limite atual" value={order.dataLimiteAtual} />
            <DetailField label="Dias restantes" value={daysLabel(order.diasRestantes)} />
            <DetailField label="Tecnologia principal" value={order.tecnologiaPrincipal} />
            <DetailField label="Tecnologias" value={order.tecnologiasEnvolvidas.join(", ")} />
            <DetailField label="Pecas totais" value={String(order.qtdTotalPecas)} />
            <DetailField label="Bloqueado" value={order.bloqueado ? "Sim" : "Nao"} />
            <DetailField label="Motivo" value={order.motivoBloqueio || "-"} />
            <DetailField label="Score de risco" value={String(order.criticidadeScore)} />
            <DetailField label="Criticidade" value={order.critico ? "Critico" : "Controlado"} />
          </div>
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-3">
          <h4 className="mb-2 text-sm font-semibold">Motivos da Criticidade</h4>
          {order.criticidadeMotivos.length === 0 ? (
            <p className="text-sm text-zinc-500">Sem gatilhos de criticidade ativos.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {order.criticidadeMotivos.map((motivo) => (
                <span
                  key={motivo}
                  className="rounded-full bg-zinc-100 px-2 py-1 text-xs text-zinc-700"
                >
                  {motivo}
                </span>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-3">
          <h4 className="mb-2 text-sm font-semibold">Gestao de Bloqueio</h4>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm"
              disabled={!canManageBlock}
            >
              {BLOCK_REASONS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <button
              type="button"
              className={`rounded-lg px-3 py-2 text-sm font-semibold ${
                canManageBlock
                  ? "bg-rose-600 text-white hover:bg-rose-700"
                  : "bg-zinc-200 text-zinc-500"
              }`}
              onClick={() => onChangeBlock(true, reason)}
              disabled={!canManageBlock}
            >
              Marcar bloqueado
            </button>
            <button
              type="button"
              className={`rounded-lg border px-3 py-2 text-sm font-semibold ${
                canManageBlock
                  ? "border-zinc-300 text-zinc-700 hover:bg-zinc-100"
                  : "border-zinc-200 text-zinc-500"
              }`}
              onClick={() => onChangeBlock(false, "")}
              disabled={!canManageBlock}
            >
              Remover bloqueio
            </button>
          </div>
          {!canManageBlock ? (
            <p className="mt-2 text-xs text-zinc-500">
              Apenas o perfil Operacao pode alterar bloqueios.
            </p>
          ) : null}
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-3">
          <h4 className="mb-2 text-sm font-semibold">Itens do Pedido</h4>
          <div className="overflow-auto">
            <table className="w-full min-w-[700px] text-sm">
              <thead className="bg-zinc-50 text-left text-xs uppercase tracking-wide text-zinc-500">
                <tr>
                  <th className="p-2">SKU</th>
                  <th className="p-2">Referencia</th>
                  <th className="p-2">Descricao</th>
                  <th className="p-2">Qtd</th>
                  <th className="p-2">Tecnologia</th>
                  <th className="p-2">Aplicacao</th>
                </tr>
              </thead>
              <tbody>
                {order.itens.map((item) => (
                  <tr key={item.itemId} className="border-t border-zinc-100">
                    <td className="p-2">{item.sku}</td>
                    <td className="p-2">{item.referencia}</td>
                    <td className="p-2">{item.descricao}</td>
                    <td className="p-2">{item.quantidade}</td>
                    <td className="p-2">{item.tecnologia}</td>
                    <td className="p-2">{item.aplicacao}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-3">
          <h4 className="mb-2 text-sm font-semibold">Historico</h4>
          <div className="grid gap-2">
            {[...order.historico].reverse().map((h) => (
              <div
                key={h.id}
                className="rounded-xl border border-zinc-100 p-2 text-sm"
              >
                <p className="font-medium capitalize">{h.tipoEvento}</p>
                <p className="text-zinc-600">
                  {h.valorAnterior} {"->"} {h.valorNovo}
                </p>
                <p className="text-xs text-zinc-500">
                  {new Date(h.dataEvento).toLocaleString("pt-BR")}
                </p>
                <p className="text-xs text-zinc-500">
                  {h.autor} ({h.origem})
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
