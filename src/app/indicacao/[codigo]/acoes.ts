"use server";

import { CODIGO_INDICACAO, emailValido } from "@/lib/indicacoes/desconto";
import { supabaseConfigurado } from "@/lib/supabase/config";
import { criarClienteServico } from "@/lib/supabase/servico";

export type EstadoIndicacao = { tipo: "inicial" } | { tipo: "registrado"; email: string } | { tipo: "erro"; mensagem: string };

/**
 * Guarda nome e e-mail de quem chegou pelo link pessoal. A indicação vale quando a pessoa paga com esse e-mail.
 * A primeira indicação de um e-mail vale; as seguintes não mudam nada (e a resposta é a mesma, sem revelar nada).
 */
export async function registrarIndicacao(_anterior: EstadoIndicacao, formData: FormData): Promise<EstadoIndicacao> {
  const codigo = String(formData.get("codigo") ?? "");
  const nome = String(formData.get("nome") ?? "")
    .trim()
    .slice(0, 120);
  const email = emailValido(String(formData.get("email") ?? ""));
  if (!CODIGO_INDICACAO.test(codigo)) return { tipo: "erro", mensagem: "Link de indicação inválido." };
  if (!nome) return { tipo: "erro", mensagem: "Diga o seu nome." };
  if (!email) return { tipo: "erro", mensagem: "Confira o e-mail digitado." };
  if (formData.get("consentimento") !== "sim") {
    return { tipo: "erro", mensagem: "Marque a autorização para registrarmos a indicação." };
  }
  if (!supabaseConfigurado()) return { tipo: "erro", mensagem: "A plataforma está fora do ar. Tente de novo mais tarde." };

  const db = criarClienteServico();
  const { data: dono } = await db.from("codigos_indicacao").select("perfil_id").eq("codigo", codigo).maybeSingle();
  if (!dono) return { tipo: "erro", mensagem: "Link de indicação inválido." };

  // Quem já é da NEXIA (ou o próprio dono do link) não vira indicação.
  const { data: perfil } = await db.from("perfis").select("id").eq("email", email).maybeSingle();
  if (!perfil) {
    const { error } = await db
      .from("indicacoes_pendentes")
      .upsert({ email, nome, indicador_id: dono.perfil_id }, { onConflict: "email", ignoreDuplicates: true });
    if (error) {
      console.error("[indicacao] falha ao registrar", { codigo: error.code });
      return { tipo: "erro", mensagem: "Não conseguimos registrar agora. Tente de novo em instantes." };
    }
  }
  return { tipo: "registrado", email };
}
