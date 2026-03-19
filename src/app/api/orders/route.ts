import { NextResponse } from "next/server";
import { Order } from "@/lib/orders";
import {
  getDataSourceKind,
  readOrdersFromDataSource,
  writeOrdersToDataSource,
} from "@/lib/data-source";
import { readSettings } from "@/lib/settings-store";

export async function GET() {
  try {
    const settings = await readSettings();
    const orders = await readOrdersFromDataSource(settings);
    return NextResponse.json({ orders, source: getDataSourceKind() });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Erro na leitura da fonte de dados." },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request) {
  const body = (await request.json()) as { orders?: Order[] };
  if (!body.orders || !Array.isArray(body.orders)) {
    return NextResponse.json(
      { error: "Payload invalido. Esperado: { orders: Order[] }" },
      { status: 400 },
    );
  }

  try {
    const settings = await readSettings();
    await writeOrdersToDataSource(body.orders, settings);
    return NextResponse.json({ ok: true, source: getDataSourceKind() });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Erro na escrita da fonte de dados." },
      { status: 500 },
    );
  }
}
