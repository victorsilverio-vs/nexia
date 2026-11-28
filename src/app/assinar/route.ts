import { NextResponse } from "next/server";
import { faixaVigente } from "@/lib/assinatura/agenda";

// Sempre calculado na hora: nada de cache, senão alguém pegaria o link do dia anterior.
export const dynamic = "force-dynamic";

export function GET() {
  const faixa = faixaVigente(new Date());
  return NextResponse.redirect(faixa.destino, {
    status: 307,
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}
