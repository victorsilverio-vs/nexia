import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { TIPOLOGIAS } from "@/lib/dossie/perguntas";
import { carregarSalas, proximaDaSala } from "@/lib/encontros";
import { ETAPAS } from "@/lib/empreendimentos/do-dossie";
import { PAPEIS_DE_MEMBRO, exigirUsuarioComTermo } from "@/lib/termos/servidor";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "../paginas.module.css";
import estilosC from "./conselho.module.css";

export const metadata: Metadata = { title: "Conselho da Cúpula" };

type ItemPauta = {
  id: string;
  nome: string;
  apresentado_por: string | null;
  cidade: string | null;
  uf: string | null;
  bairro: string | null;
  area_terreno: number | null;
  tipologias: string[] | null;
  situacao_terreno: string | null;
  etapa_atual: number | null;
  resumo: string;
  data_conselho: string | null;
};

const dataBr = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

/** Pauta do Conselho da Cúpula: só leitura, para a Cúpula, a equipe e o admin. */
export default async function PaginaConselho() {
  const usuario = await exigirUsuarioComTermo(PAPEIS_DE_MEMBRO);
  const supabase = await criarClienteServidor();
  if (usuario.papel === "membro") {
    const { data } = await supabase.from("membros_cupula").select("perfil_id").eq("perfil_id", usuario.id).maybeSingle();
    if (!data) redirect("/?acesso=negado");
  }

  const [{ data }, salas] = await Promise.all([supabase.rpc("pauta_do_conselho"), carregarSalas(supabase)]);
  const pauta = (data ?? []) as ItemPauta[];
  const sala = salas.find((s) => s.tipo === "conselho");
  const proxima = sala ? proximaDaSala(sala) : null;

  // Registra quem da Cúpula abriu a pauta (primeira vez de cada item).
  if (pauta.length) await supabase.rpc("registrar_acesso_conselho");

  return (
    <>
      <h1 className={estilos.titulo}>Conselho da Cúpula</h1>
      {sala ? (
        <section className={`cartao ${estilosC.sala}`}>
          <div>
            <strong>{proxima ? `Próximo Conselho: ${proxima}` : sala.quando || "Data a definir"}</strong>
          </div>
          {sala.link ? (
            <a href={sala.link} target="_blank" rel="noreferrer noopener" className="botao botao-primario">
              Entrar na sala
            </a>
          ) : null}
        </section>
      ) : null}
      <p className={estilosC.aviso}>
        Informações confidenciais, compartilhadas só com a Cúpula para análise no Conselho. Não repasse nem copie (cláusula 8 do
        Termo de Adesão).
      </p>
      {pauta.length ? (
        <div className={estilosC.lista}>
          {pauta.map((p) => {
            const local = [p.bairro, [p.cidade, p.uf].filter(Boolean).join("/")].filter(Boolean).join(", ");
            return (
              <article key={p.id} className="cartao">
                <h2 className={estilosC.nome}>{p.nome}</h2>
                <p className={estilosC.meta}>
                  {[
                    p.apresentado_por && `Apresentado por ${p.apresentado_por}`,
                    p.data_conselho && `Conselho de ${dataBr(p.data_conselho)}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <dl className={estilosC.ficha}>
                  <dt>Local</dt>
                  <dd>{local || "—"}</dd>
                  <dt>Área do terreno</dt>
                  <dd>{p.area_terreno ? `${Number(p.area_terreno).toLocaleString("pt-BR")} m²` : "—"}</dd>
                  <dt>Tipologia</dt>
                  <dd>
                    {p.tipologias?.length
                      ? p.tipologias.map((t) => TIPOLOGIAS.find((o) => o.valor === t)?.rotulo ?? t).join(", ")
                      : "—"}
                  </dd>
                  <dt>Terreno</dt>
                  <dd>{p.situacao_terreno || "—"}</dd>
                  <dt>Etapa</dt>
                  <dd>{p.etapa_atual ? `${p.etapa_atual}. ${ETAPAS[p.etapa_atual - 1]}` : "—"}</dd>
                </dl>
                <p className={estilosC.resumo}>{p.resumo}</p>
              </article>
            );
          })}
        </div>
      ) : (
        <p className={estilos.vazio}>Nenhum negócio na pauta do próximo Conselho.</p>
      )}
      {usuario.papel === "admin" ? (
        <p className={estilosC.meta}>
          Para incluir um negócio, abra o <Link href="/empreendimentos">empreendimento</Link> e use o quadro &quot;Conselho da
          Cúpula&quot;.
        </p>
      ) : null}
    </>
  );
}
