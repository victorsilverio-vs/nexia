import { NextResponse, type NextRequest } from "next/server";
import { processarAviso } from "@/lib/asaas/processar";
import { lerAviso, tokenValido } from "@/lib/asaas/webhook";
import { origemDoSite } from "@/lib/site";
import { servicoConfigurado } from "@/lib/supabase/servico";

export const dynamic = "force-dynamic";

/**
 * Aviso de pagamento do Asaas (webhook). Configurado no painel do Asaas com o token
 * ASAAS_WEBHOOK_TOKEN, que chega no cabeçalho asaas-access-token.
 */
export async function POST(request: NextRequest) {
  if (!tokenValido(request.headers.get("asaas-access-token"), process.env.ASAAS_WEBHOOK_TOKEN)) {
    return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
  }
  const aviso = lerAviso(await request.json().catch(() => null));
  if (!aviso) return NextResponse.json({ erro: "aviso inválido" }, { status: 400 });
  if (!servicoConfigurado()) return NextResponse.json({ erro: "servidor sem configuração" }, { status: 503 });

  const r = await processarAviso(aviso, `${await origemDoSite()}/entrar`);
  // Falha inesperada → 500, e o Asaas tenta de novo mais tarde. O resto → 200.
  return NextResponse.json({ ok: r.ok, resultado: r.resultado }, { status: r.ok ? 200 : 500 });
}
