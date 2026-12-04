import "server-only";
import { cache } from "react";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { acessoPelaAssinatura, type Acesso, type MinhaAssinatura } from "./acesso";

/** Situação da assinatura de quem está logado (a função do banco só devolve a própria). */
export const meuAcesso = cache(async (): Promise<Acesso> => {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("minha_assinatura");
  // Na dúvida (falha de consulta), não bloqueia: a equipe confere na página de Assinaturas.
  if (error) return { tipo: "liberado" };
  return acessoPelaAssinatura(((data ?? []) as NonNullable<MinhaAssinatura>[])[0] ?? null);
});
