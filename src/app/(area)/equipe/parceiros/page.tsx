import type { Metadata } from "next";
import Link from "next/link";
import { exigirUsuario } from "@/lib/auth/sessao";
import { perfilCompleto, rotuloServico, type LinhaParceiro } from "@/lib/parceiros/perfil";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { TERMO_PARCERIA } from "@/lib/termos/termo";
import estilos from "../../paginas.module.css";
import estilosEquipe from "../equipe.module.css";
import { ParceirosEsperados } from "./esperados";

export const metadata: Metadata = { title: "Parceiros" };

function situacao(termo: boolean, p: LinhaParceiro | undefined): { texto: string; destaque: boolean } {
  if (!termo) return { texto: "Falta aceitar o Termo de Parceria", destaque: false };
  if (!p || !perfilCompleto(p)) return { texto: "Perfil em preenchimento", destaque: false };
  if (!p.visivel) return { texto: "Perfil completo: revisar e publicar", destaque: true };
  return { texto: "Visível no Hub", destaque: false };
}

export default async function PaginaParceirosEquipe() {
  await exigirUsuario(["admin", "equipe"]);
  const supabase = await criarClienteServidor();
  const { data: perfis } = await supabase.from("perfis").select("id, nome, email").eq("papel", "parceiro").order("nome");
  const ids = (perfis ?? []).map((p) => p.id);
  const [{ data: hub }, { data: aceites }] = ids.length
    ? await Promise.all([
        supabase.from("parceiros").select("*").in("perfil_id", ids),
        supabase.from("aceites_termo").select("perfil_id").in("perfil_id", ids).eq("termo", TERMO_PARCERIA.termo),
      ])
    : [{ data: [] }, { data: [] }];
  const porId = new Map(((hub ?? []) as LinhaParceiro[]).map((p) => [p.perfil_id, p]));
  const comTermo = new Set((aceites ?? []).map((a) => a.perfil_id));
  const { data: esperados } = await supabase.from("parceiros_esperados").select("email, usado_em").order("criado_em");

  return (
    <>
      <div className={estilosEquipe.cabecalho}>
        <h1 className={estilos.titulo}>Parceiros</h1>
        <Link href="/equipe/novo?tipo=parceiro" className="botao botao-primario">
          Cadastrar parceiro
        </Link>
      </div>
      <p>
        Quem paga o link de parceiro no Asaas aparece aqui sozinho. Depois de aceitar o Termo de Parceria, o parceiro preenche o
        perfil; ele só aparece para os membros quando vocês clicam em <strong>Publicar no Hub</strong> na ficha.{" "}
        <Link href="/parceiros">Ver a vitrine como os membros veem</Link>.
      </p>
      {perfis?.length ? (
        <ul className={estilosEquipe.lista}>
          {perfis.map((pf) => {
            const p = porId.get(pf.id);
            const s = situacao(comTermo.has(pf.id), p);
            return (
              <li key={pf.id}>
                <Link href={`/equipe/parceiros/${pf.id}`} className={estilosEquipe.linha}>
                  <span className={estilosEquipe.nome}>{p?.nome_publico || pf.nome || pf.email}</span>
                  <span className={estilosEquipe.detalhe}>
                    {p?.servicos.length ? p.servicos.map(rotuloServico).join(", ") : "Serviços não informados"} · {pf.email}
                  </span>
                  <span className={s.destaque ? estilosEquipe.situacaoDestaque : estilosEquipe.detalhe}>{s.texto}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={estilos.vazio}>Nenhum parceiro cadastrado ainda.</p>
      )}
      <ParceirosEsperados lista={esperados ?? []} />
    </>
  );
}
