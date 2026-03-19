import { NextResponse } from "next/server";
import { CriticalitySettings } from "@/lib/criticality-settings";
import { readOrders, writeOrders } from "@/lib/orders-store";
import { readSettings, writeSettings } from "@/lib/settings-store";

export async function GET() {
  const settings = await readSettings();
  return NextResponse.json({ settings });
}

export async function PUT(request: Request) {
  const body = (await request.json()) as { settings?: Partial<CriticalitySettings> };
  if (!body.settings) {
    return NextResponse.json(
      { error: "Payload invalido. Esperado: { settings: CriticalitySettings }" },
      { status: 400 },
    );
  }

  const settings = await writeSettings(body.settings);
  const orders = await readOrders(settings);
  await writeOrders(orders, settings);
  return NextResponse.json({ ok: true, settings });
}
