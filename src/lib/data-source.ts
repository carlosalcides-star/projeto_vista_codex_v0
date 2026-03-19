import { CriticalitySettings } from "@/lib/criticality-settings";
import { Order } from "@/lib/orders";
import { readOrders as readFileOrders, writeOrders as writeFileOrders } from "@/lib/orders-store";

type DataSourceKind = "file" | "sheets";

const sourceKind = (process.env.DATA_SOURCE_KIND as DataSourceKind | undefined) ?? "file";

async function readFromSheets(settings: CriticalitySettings): Promise<Order[]> {
  void settings;
  throw new Error(
    "DATA_SOURCE_KIND=sheets ainda nao configurado. Defina credenciais e implementacao do conector Google Sheets.",
  );
}

async function writeToSheets(
  orders: Order[],
  settings: CriticalitySettings,
): Promise<void> {
  void orders;
  void settings;
  throw new Error(
    "DATA_SOURCE_KIND=sheets ainda nao configurado para escrita. Implemente sincronizacao no conector.",
  );
}

export async function readOrdersFromDataSource(settings: CriticalitySettings) {
  if (sourceKind === "sheets") return readFromSheets(settings);
  return readFileOrders(settings);
}

export async function writeOrdersToDataSource(
  orders: Order[],
  settings: CriticalitySettings,
) {
  if (sourceKind === "sheets") return writeToSheets(orders, settings);
  return writeFileOrders(orders, settings);
}

export function getDataSourceKind() {
  return sourceKind;
}
