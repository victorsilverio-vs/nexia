import type { SupabaseClient } from "@supabase/supabase-js";
import { descreverData, proximaOcorrencia } from "@/lib/lembretes/agenda";

export const TIPOS_SALA = ["live", "board", "conselho"] as const;
export type TipoSala = (typeof TIPOS_SALA)[number];

export type Sala = {
  tipo: TipoSala;
  nome: string;
  quando: string;
  link: string | null;
  diaSemana: number | null;
  hora: string | null;
  aCadaSemanas: number;
  referencia: string | null;
  lembretes: boolean;
};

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
  const { data } = await supabase
    .from("salas_encontro")
    .select("tipo, nome, quando, link, dia_semana, hora, a_cada_semanas, referencia, lembretes")
    .order("ordem");
  return (data ?? [])
    .filter((s) => ehTipoSala(s.tipo))
    .map((s) => ({
      tipo: s.tipo,
      nome: s.nome,
      quando: s.quando,
      link: s.link,
      diaSemana: s.dia_semana,
      hora: s.hora ? String(s.hora).slice(0, 5) : null,
      aCadaSemanas: s.a_cada_semanas ?? 1,
      referencia: s.referencia,
      lembretes: s.lembretes ?? true,
    }));
}

/** "quarta, 10/12, às 18h", ou null se o dia e a hora não estiverem preenchidos. */
export function proximaDaSala(s: Sala, agora = new Date()): string | null {
  const d = proximaOcorrencia(
    { diaSemana: s.diaSemana, hora: s.hora, aCadaSemanas: s.aCadaSemanas, referencia: s.referencia },
    agora,
  );
  return d ? descreverData(d) : null;
}
