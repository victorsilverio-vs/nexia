import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PendenciaVista } from "@/components/pendencias/cartao";

type Linha = {
  id: string;
  tipo: PendenciaVista["tipo"];
  titulo: string;
  detalhes: Record<string, unknown>;
  status: PendenciaVista["status"];
  criada_em: string;
  resposta: string | null;
  membro_id: string | null;
  empreendimento_id: string | null;
  atribuida_a: string | null;
};

/** Equipe que pode receber delegação (só o admin lê os perfis de todos). */
export async function carregarEquipe(supabase: SupabaseClient): Promise<{ id: string; nome: string }[]> {
  const { data } = await supabase.from("perfis").select("id, nome, email").eq("papel", "equipe").order("nome");
  return (data ?? []).map((p) => ({ id: p.id, nome: p.nome || p.email }));
}

/** Pendências com nomes de membro, empreendimento e de quem recebeu a delegação. */
export async function carregarPendencias(
  supabase: SupabaseClient,
  filtro: { abertas: boolean; atribuidaA?: string | null; empreendimentoId?: string; limite?: number },
): Promise<PendenciaVista[]> {
  let q = supabase
    .from("pendencias")
    .select("id, tipo, titulo, detalhes, status, criada_em, resposta, membro_id, empreendimento_id, atribuida_a");
  q = filtro.abertas ? q.eq("status", "aberta") : q.neq("status", "aberta");
  if (filtro.atribuidaA === null) q = q.is("atribuida_a", null);
  else if (filtro.atribuidaA) q = q.eq("atribuida_a", filtro.atribuidaA);
  if (filtro.empreendimentoId) q = q.eq("empreendimento_id", filtro.empreendimentoId);
  const { data } = await q.order("criada_em", { ascending: !filtro.abertas ? false : true }).limit(filtro.limite ?? 200);
  const linhas = (data ?? []) as Linha[];

  const idsPerfis = [...new Set(linhas.flatMap((l) => [l.membro_id, l.atribuida_a]).filter(Boolean))] as string[];
  const idsEmp = [...new Set(linhas.map((l) => l.empreendimento_id).filter(Boolean))] as string[];
  const [{ data: perfis }, { data: emps }] = await Promise.all([
    idsPerfis.length ? supabase.from("perfis").select("id, nome, email").in("id", idsPerfis) : Promise.resolve({ data: [] }),
    idsEmp.length ? supabase.from("empreendimentos").select("id, nome").in("id", idsEmp) : Promise.resolve({ data: [] }),
  ]);
  const nome = new Map((perfis ?? []).map((p: { id: string; nome: string; email: string }) => [p.id, p.nome || p.email]));
  const emp = new Map((emps ?? []).map((e: { id: string; nome: string }) => [e.id, e.nome]));

  return linhas.map((l) => ({
    id: l.id,
    tipo: l.tipo,
    titulo: l.titulo,
    detalhes: l.detalhes ?? {},
    status: l.status,
    criadaEm: l.criada_em,
    resposta: l.resposta,
    membro: l.membro_id ? { id: l.membro_id, nome: nome.get(l.membro_id) ?? "" } : null,
    empreendimento: l.empreendimento_id
      ? { id: l.empreendimento_id, nome: emp.get(l.empreendimento_id) ?? "Empreendimento" }
      : null,
    atribuidaA: l.atribuida_a ? { id: l.atribuida_a, nome: nome.get(l.atribuida_a) ?? "equipe" } : null,
  }));
}
