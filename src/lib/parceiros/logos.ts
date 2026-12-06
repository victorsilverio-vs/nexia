import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BUCKET_LOGO, type LinhaParceiro } from "./perfil";

/** Links temporários (1 hora) das logomarcas, por parceiro. Quem não pode ver a logo fica sem link. */
export async function linksDasLogos(supabase: SupabaseClient, linhas: Pick<LinhaParceiro, "perfil_id" | "logo">[]) {
  const comLogo = linhas.filter((l) => l.logo);
  const mapa = new Map<string, string>();
  if (!comLogo.length) return mapa;
  const { data } = await supabase.storage.from(BUCKET_LOGO).createSignedUrls(
    comLogo.map((l) => l.logo!),
    3600,
  );
  const porCaminho = new Map((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path!, d.signedUrl]));
  for (const l of comLogo) {
    const url = porCaminho.get(l.logo!);
    if (url) mapa.set(l.perfil_id, url);
  }
  return mapa;
}
