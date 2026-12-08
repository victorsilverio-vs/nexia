import type { Metadata } from "next";
import Link from "next/link";
import { exigirUsuario } from "@/lib/auth/sessao";
import { iaConfigurada } from "@/lib/planejamento/ia";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "../../paginas.module.css";
import estilosP from "./planejamentos.module.css";

export const metadata: Metadata = { title: "Planejamentos" };

const SITUACAO = {
  sem: "Sem planejamento",
  sem_ia: "Rascunho (à mão)",
  gerando: "IA escrevendo",
  pronto: "Rascunho da IA pronto",
  erro: "IA falhou: montar à mão",
} as const;

export default async function PaginaPlanejamentos() {
  await exigirUsuario(["admin"]);
  const supabase = await criarClienteServidor();
  const [{ data: membros }, { data: planos }, { data: dossies }] = await Promise.all([
    supabase.from("perfis").select("id, nome, email").eq("papel", "membro").order("nome"),
    supabase.from("planejamentos").select("membro_id, ia_status, versao_publicada, atualizado_em"),
    supabase.from("dossies").select("membro_id, status"),
  ]);
  const porMembro = new Map((planos ?? []).map((p) => [p.membro_id, p]));
  const enviado = new Set((dossies ?? []).filter((d) => d.status === "enviado").map((d) => d.membro_id));
  const lista = (membros ?? []).sort((a, b) => Number(enviado.has(b.id)) - Number(enviado.has(a.id)));

  return (
    <>
      <h1 className={estilos.titulo}>Planejamentos estratégicos</h1>
      <p>
        <Link href="/mesa/orientacoes">Orientações para a IA</Link>
        {iaConfigurada() ? "" : " · IA desligada: os planejamentos são montados à mão."}
      </p>
      {lista.length ? (
        <div style={{ overflowX: "auto" }}>
          <table className={estilosP.tabela}>
            <thead>
              <tr>
                <th>Membro</th>
                <th>Dossiê</th>
                <th>Planejamento</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((m) => {
                const p = porMembro.get(m.id);
                const rotulo = p?.versao_publicada
                  ? `Publicado (versão ${p.versao_publicada})`
                  : SITUACAO[(p ? p.ia_status : "sem") as keyof typeof SITUACAO];
                return (
                  <tr key={m.id}>
                    <td>
                      <Link href={`/mesa/planejamentos/${m.id}`}>{m.nome || m.email}</Link>
                    </td>
                    <td>{enviado.has(m.id) ? "Enviado" : "Em preenchimento"}</td>
                    <td>
                      <span
                        className={`${estilosP.etiqueta} ${p?.versao_publicada ? estilosP.etiquetaPublicada : p?.ia_status === "pronto" ? estilosP.etiquetaPronta : ""}`}
                      >
                        {rotulo}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className={estilos.vazio}>Nenhum membro ainda.</p>
      )}
    </>
  );
}
