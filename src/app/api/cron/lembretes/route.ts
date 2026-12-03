import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { rodarLembretes } from "@/lib/lembretes/rodar";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

function autorizado(cabecalho: string | null): boolean {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || !cabecalho) return false;
  const esperado = Buffer.from(`Bearer ${segredo}`);
  const recebido = Buffer.from(cabecalho);
  return esperado.length === recebido.length && timingSafeEqual(esperado, recebido);
}

/** Chamada de hora em hora pela Vercel (vercel.json), com o CRON_SECRET no cabeçalho. */
export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) return NextResponse.json({ erro: "CRON_SECRET não configurado" }, { status: 503 });
  if (!autorizado(request.headers.get("authorization"))) return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
  const relatorio = await rodarLembretes();
  return NextResponse.json(relatorio);
}
