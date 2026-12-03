import type { SupabaseClient } from "@supabase/supabase-js";

export const TIPOS_SALA = ["live", "board", "conselho"] as const;
export type TipoSala = (typeof TIPOS_SALA)[number];

export type Sala = { tipo: TipoSala; nome: string; quando: string; link: string | null };

export function ehTipoSala(v: unknown): v is TipoSala {
  return typeof v === "string" && (TIPOS_SALA as readonly string[]).includes(v);
}

/** Link da sala: só https, até 500 caracteres. Vazio vira null (sem link). "invalido" se não for aceitável. */
export function limparLinkSala(v: unknown): string | null | "invalido" {
  if (typeof v !== "string" || !v.trim()) return null;
  const t = v.trim();
  if (t.length > 500) return "invalido";
  try {
    const u = new URL(t);
    return u.protocol === "https:" && u.hostname.includes(".") ? t : "invalido";
  } catch {
    return "invalido";
  }
}

/** Salas que o usuário pode ver (o RLS esconde o Conselho de quem não é da Cúpula). */
export async function carregarSalas(supabase: SupabaseClient): Promise<Sala[]> {
  const { data } = await supabase.from("salas_encontro").select("tipo, nome, quando, link").order("ordem");
  return (data ?? []).filter((s) => ehTipoSala(s.tipo)) as Sala[];
}
