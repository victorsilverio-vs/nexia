import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizarConteudo, type ItemAcao } from "@/lib/planejamento/conteudo";
import { ehStatus, ehTipoNota, type StatusItem, type TipoNota } from "./regras";

export const BUCKET_EVIDENCIAS = "evidencias";

export type Evidencia = {
  id: string;
  nome: string;
  /** Link externo, ou link temporário (1 hora) para o arquivo. */
  href: string | null;
  arquivo: boolean;
  criadoEm: string;
};

export type Nota = {
  id: string;
  tipo: TipoNota;
  texto: string;
  resposta: string | null;
  discutidaEm: string | null;
  criadoEm: string;
};

export type ItemExecucao = ItemAcao & {
  status: StatusItem;
  concluidoEm: string | null;
  comentario: string | null;
  revisadoEm: string | null;
  evidencias: Evidencia[];
  notas: Nota[];
};

type Registro = {
  membro_id: string;
  item_id: string;
  status: string;
  concluido_em: string | null;
  comentario: string | null;
  revisado_em: string | null;
};

/** Plano de ação da última versão publicada de cada membro. */
export async function planosPublicados(supabase: SupabaseClient, membros: string[]): Promise<Map<string, ItemAcao[]>> {
  const mapa = new Map<string, ItemAcao[]>();
  if (!membros.length) return mapa;
  const { data } = await supabase
    .from("planejamentos_versoes")
    .select("membro_id, versao, conteudo")
    .in("membro_id", membros)
    .order("versao", { ascending: false });
  for (const v of data ?? []) {
    if (mapa.has(v.membro_id)) continue; // a primeira é a mais recente
    mapa.set(v.membro_id, normalizarConteudo(v.conteudo).planoAcao);
  }
  return mapa;
}

/**
 * Junta itens do plano com situação, evidências e notas.
 * `pares` limita a itens específicos; sem ele, traz todos os itens dos membros informados.
 */
export async function detalharItens(
  supabase: SupabaseClient,
  membros: string[],
  opcoes: { pares?: { membroId: string; itemId: string }[] } = {},
): Promise<Map<string, ItemExecucao[]>> {
  const resultado = new Map<string, ItemExecucao[]>();
  if (!membros.length) return resultado;

  const [planos, { data: regs }, { data: evs }, { data: nts }] = await Promise.all([
    planosPublicados(supabase, membros),
    supabase
      .from("execucao_itens")
      .select("membro_id, item_id, status, concluido_em, comentario, revisado_em")
      .in("membro_id", membros),
    supabase
      .from("evidencias")
      .select("id, membro_id, item_id, nome, arquivo_path, url, criado_em")
      .in("membro_id", membros)
      .order("criado_em"),
    supabase
      .from("notas")
      .select("id, membro_id, item_id, tipo, texto, resposta, discutida_em, criado_em")
      .in("membro_id", membros)
      .order("criado_em"),
  ]);

  const chave = (m: string, i: string) => `${m}:${i}`;
  const filtro = opcoes.pares ? new Set(opcoes.pares.map((p) => chave(p.membroId, p.itemId))) : null;

  // Links temporários para os arquivos (o RLS do storage confere quem pode ler).
  const caminhos = (evs ?? []).map((e) => e.arquivo_path).filter((c): c is string => Boolean(c));
  const assinados = new Map<string, string>();
  if (caminhos.length) {
    const { data } = await supabase.storage.from(BUCKET_EVIDENCIAS).createSignedUrls(caminhos, 3600);
    for (const s of data ?? []) if (s.path && s.signedUrl) assinados.set(s.path, s.signedUrl);
  }

  const registros = new Map<string, Registro>();
  for (const r of (regs ?? []) as Registro[]) registros.set(chave(r.membro_id, r.item_id), r);

  const evidencias = new Map<string, Evidencia[]>();
  for (const e of evs ?? []) {
    const k = chave(e.membro_id, e.item_id);
    const lista = evidencias.get(k) ?? [];
    lista.push({
      id: e.id,
      nome: e.nome,
      href: e.url ?? (e.arquivo_path ? (assinados.get(e.arquivo_path) ?? null) : null),
      arquivo: Boolean(e.arquivo_path),
      criadoEm: e.criado_em,
    });
    evidencias.set(k, lista);
  }

  const notas = new Map<string, Nota[]>();
  for (const n of nts ?? []) {
    if (!ehTipoNota(n.tipo)) continue;
    const k = chave(n.membro_id, n.item_id);
    const lista = notas.get(k) ?? [];
    lista.push({
      id: n.id,
      tipo: n.tipo,
      texto: n.texto,
      resposta: n.resposta,
      discutidaEm: n.discutida_em,
      criadoEm: n.criado_em,
    });
    notas.set(k, lista);
  }

  for (const membro of membros) {
    const itens = (planos.get(membro) ?? [])
      .filter((i) => !filtro || filtro.has(chave(membro, i.id)))
      .map((i): ItemExecucao => {
        const r = registros.get(chave(membro, i.id));
        return {
          ...i,
          status: r && ehStatus(r.status) ? r.status : "a_fazer",
          concluidoEm: r?.concluido_em ?? null,
          comentario: r?.comentario ?? null,
          revisadoEm: r?.revisado_em ?? null,
          evidencias: evidencias.get(chave(membro, i.id)) ?? [],
          notas: notas.get(chave(membro, i.id)) ?? [],
        };
      });
    resultado.set(membro, itens);
  }
  return resultado;
}

/** Nomes dos membros (equipe e admin leem perfis). */
export async function nomesDosMembros(supabase: SupabaseClient, membros: string[]): Promise<Map<string, string>> {
  const mapa = new Map<string, string>();
  if (!membros.length) return mapa;
  const { data } = await supabase.from("perfis").select("id, nome").in("id", membros);
  for (const p of data ?? []) mapa.set(p.id, p.nome || "Membro");
  return mapa;
}
