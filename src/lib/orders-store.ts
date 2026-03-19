import { promises as fs } from "node:fs";
import path from "node:path";
import {
  CriticalitySettings,
  DEFAULT_CRITICALITY_SETTINGS,
} from "@/lib/criticality-settings";
import {
  createHistoryEvent,
  HistoryItem,
  normalizeQueue,
  Order,
  seedOrders,
  withDerivedFields,
} from "@/lib/orders";

const dataDir = path.join(process.cwd(), "data");
const dataFile = path.join(dataDir, "orders.json");

function normalizeHistory(history: HistoryItem[]) {
  return history.map((event) =>
    createHistoryEvent({
      ...event,
      id: event.id,
      dataEvento: event.dataEvento,
      autor: event.autor,
      origem: event.origem,
    }),
  );
}

function hydrateOrder(order: Order, settings: CriticalitySettings): Order {
  return withDerivedFields(
    {
      ...order,
      historico: normalizeHistory(order.historico ?? []),
      criticidadeScore: order.criticidadeScore ?? 0,
      criticidadeMotivos: order.criticidadeMotivos ?? [],
    },
    settings,
  );
}

export async function readOrders(
  settings: CriticalitySettings = DEFAULT_CRITICALITY_SETTINGS,
) {
  try {
    const raw = await fs.readFile(dataFile, "utf-8");
    const parsed = JSON.parse(raw) as Order[];
    return normalizeQueue(parsed.map((item) => hydrateOrder(item, settings)));
  } catch {
    const seeded = seedOrders(settings);
    await writeOrders(seeded, settings);
    return seeded;
  }
}

export async function writeOrders(
  orders: Order[],
  settings: CriticalitySettings = DEFAULT_CRITICALITY_SETTINGS,
) {
  await fs.mkdir(dataDir, { recursive: true });
  const normalized = normalizeQueue(orders.map((item) => hydrateOrder(item, settings)));
  await fs.writeFile(dataFile, JSON.stringify(normalized, null, 2), "utf-8");
}
