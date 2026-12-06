import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CartaoPendencia } from "@/components/pendencias/cartao";
import estilosP from "@/components/pendencias/pendencias.module.css";
import { podeCadastrarMembros } from "@/lib/auth/papeis";
import { TIPOLOGIAS } from "@/lib/dossie/perguntas";
import { ETAPAS, ROTULO_PAPEL_PARTICIPACAO } from "@/lib/empreendimentos/do-dossie";
import { carregarEquipe, carregarPendencias } from "@/lib/pendencias";
import { PAPEIS_DE_MEMBRO, exigirUsuarioComTermo } from "@/lib/termos/servidor";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "../../paginas.module.css";
import estilosE from "../empreendimentos.module.css";
import { CartaoConselho } from "../../conselho/cartao-empreendimento";
import { ListaBusinessPlans } from "@/components/business-plan/lista-bp";
import { ListaEstudos } from "@/components/viabilidade/lista-estudos";
import { ListaMercado, type ItemMercado } from "@/components/mercado/lista-mercado";
import { faltando, normalizar as normalizarBP } from "@/lib/business-plan/conteudo";
import { numerosDoEstudo } from "@/lib/business-plan/numeros";
import { COLUNAS_ESTUDO, type LinhaEstudo } from "@/lib/viabilidade/estudos";
import { membroPodeUsar, situacaoBusinessPlan, ETAPA_MINIMA } from "@/lib/empreendimentos/ferramentas";
import { BotaoLiberarBP, BotaoRemover, FormularioEdicao, FormularioParticipante, FormularioSolicitacao } from "./formularios";

export const metadata: Metadata = { title: "Empreendimento" };

const ID_VALIDO = /^[0-9a-f-]{36}$/i;
const STATUS = { aberta: "Em análise", resolvida: "Atendida", recusada: "Não atendida" } as const;

export default async function PaginaEmpreendimento({ params }: { params: Promise<{ id: string }> }) {
  const usuario = await exigirUsuarioComTermo(PAPEIS_DE_MEMBRO);
  const { id } = await params;
  if (!ID_VALIDO.test(id)) notFound();

  const supabase = await criarClienteServidor();
  const { data: emp } = await supabase
    .from("empreendimentos")
    .select(
      "id, nome, cidade, uf, bairro, area_terreno, tipologias, situacao_terreno, etapa_atual, business_plan_liberado, ideia",
    )
    .eq("id", id)
    .maybeSingle();
  if (!emp) notFound();

  const equipeOuAdmin = podeCadastrarMembros(usuario.papel);
  // Membro: cada ferramenta aparece na sua etapa (o RLS garante o mesmo no banco).
  const membro = !equipeOuAdmin;
  const verMercado = !membro || membroPodeUsar("mercado", emp.etapa_atual, emp.business_plan_liberado);
  const verViabilidade = !membro || membroPodeUsar("viabilidade", emp.etapa_atual, emp.business_plan_liberado);
  const verBP = !membro || membroPodeUsar("business_plan", emp.etapa_atual, emp.business_plan_liberado);
  const [{ data: participantes }, pendencias, equipe, { data: estudos }, { data: planosBP }, { data: mercado }] =
    await Promise.all([
      supabase.rpc("participantes_do_empreendimento", { p_empreendimento: id }),
      carregarPendencias(supabase, { abertas: true, empreendimentoId: id }),
      usuario.papel === "admin" ? carregarEquipe(supabase) : Promise.resolve([]),
      supabase.from("estudos_viabilidade").select(COLUNAS_ESTUDO).eq("empreendimento_id", id).order("criado_em"),
      supabase
        .from("business_plans")
        .select("id, nome, estudo_id, dados, atualizado_em")
        .eq("empreendimento_id", id)
        .order("criado_em"),
      verMercado
        ? supabase
            .from("estudos_mercado")
            .select("id, nome, status, atualizado_em, concorrentes:dados->concorrentes")
            .eq("empreendimento_id", id)
            .order("criado_em")
        : Promise.resolve({ data: [] }),
    ]);
  const listaMercado: ItemMercado[] = (mercado ?? []).map((x) => ({
    id: x.id,
    nome: x.nome,
    status: x.status,
    atualizado_em: x.atualizado_em,
    concorrentes: Array.isArray(x.concorrentes) ? x.concorrentes.length : 0,
  }));
  const listaBP = (planosBP ?? []).map((p) => {
    const est = (estudos ?? []).find((x) => x.id === p.estudo_id) as LinhaEstudo | undefined;
    const n = est ? numerosDoEstudo(est.tipo, est.dados) : null;
    return {
      id: p.id,
      nome: p.nome,
      atualizado_em: p.atualizado_em,
      faltam: faltando(normalizarBP(p.dados, p.id), Boolean(n && !n.bloqueado)).length,
    };
  });
  const conselho =
    usuario.papel === "admin"
      ? ((
          await supabase
            .from("conselho_pauta")
            .select("id, resumo, data_conselho, analisado_em, parecer")
            .eq("empreendimento_id", id)
            .order("incluido_em", { ascending: false })
        ).data ?? [])
      : [];
  const aberta = conselho.find((c) => !c.analisado_em);
  const acessos = aberta
    ? ((await supabase.from("conselho_acessos").select("perfil_id", { count: "exact", head: true }).eq("pauta_id", aberta.id))
        .count ?? 0)
    : 0;
  const historico =
    usuario.papel === "membro" ? await carregarPendencias(supabase, { abertas: false, empreendimentoId: id, limite: 20 }) : [];
  const local = [emp.bairro, [emp.cidade, emp.uf].filter(Boolean).join("/")].filter(Boolean).join(", ");
  const lista = (participantes ?? []) as {
    membro_id: string;
    nome: string;
    papel: keyof typeof ROTULO_PAPEL_PARTICIPACAO;
    percentual: number | null;
  }[];

  return (
    <>
      <Link href="/empreendimentos" className={estilosE.voltar}>
        ← Empreendimentos
      </Link>
      <h1 className={estilos.titulo}>{emp.nome}</h1>
      {emp.ideia ? (
        <p className={estilosE.aviso}>
          Pesquisa de cidade: ainda não é um empreendimento definido. Quando o terreno e o produto estiverem claros,
          {membro
            ? " a equipe NEXIA transforma esta pesquisa no empreendimento."
            : " desmarque a pesquisa em Editar dados e ajuste o nome."}
        </p>
      ) : null}

      <ol className={estilosE.etapas} aria-label="Etapas">
        {ETAPAS.map((e, i) => (
          <li
            key={e}
            title={`${i + 1}. ${e}`}
            className={
              emp.etapa_atual === i + 1 ? estilosE.atual : emp.etapa_atual && i + 1 < emp.etapa_atual ? estilosE.feita : undefined
            }
          >
            {i + 1}
          </li>
        ))}
      </ol>
      <p>
        {emp.etapa_atual ? `Etapa ${emp.etapa_atual}: ${ETAPAS[emp.etapa_atual - 1]}` : "Etapa a definir na reunião inicial."}
      </p>

      <section className={estilosE.secao}>
        <h2>Dados</h2>
        <dl className={estilosE.ficha}>
          <dt>Local</dt>
          <dd>{local || "A definir"}</dd>
          <dt>Área do terreno</dt>
          <dd>{emp.area_terreno ? `${Number(emp.area_terreno).toLocaleString("pt-BR")} m²` : "—"}</dd>
          <dt>Tipologia</dt>
          <dd>
            {emp.tipologias?.length
              ? emp.tipologias.map((t: string) => TIPOLOGIAS.find((o) => o.valor === t)?.rotulo ?? t).join(", ")
              : "—"}
          </dd>
          <dt>Terreno</dt>
          <dd>{emp.situacao_terreno || "—"}</dd>
        </dl>
      </section>

      {verMercado ? (
        <section className={estilosE.secao} id="mercado">
          <h2>Estudo de mercado</h2>
          {!membro && !membroPodeUsar("mercado", emp.etapa_atual, true) ? (
            <p className={estilosE.aviso}>O membro vê esta ferramenta a partir da etapa {ETAPA_MINIMA.mercado}.</p>
          ) : null}
          <ListaMercado empreendimentoId={id} estudos={listaMercado} />
        </section>
      ) : null}

      {verViabilidade ? (
        <section className={estilosE.secao} id="viabilidade">
          <h2>Estudos de viabilidade</h2>
          {!membro && !membroPodeUsar("viabilidade", emp.etapa_atual, true) ? (
            <p className={estilosE.aviso}>O membro vê esta ferramenta a partir da etapa {ETAPA_MINIMA.viabilidade}.</p>
          ) : null}
          <ListaEstudos empreendimentoId={id} estudos={(estudos ?? []) as LinhaEstudo[]} />
        </section>
      ) : null}

      {verBP ? (
        <section className={estilosE.secao} id="business-plan">
          <h2>Business plan</h2>
          {!membro ? (
            <p className={estilosE.aviso}>
              {situacaoBusinessPlan(emp.etapa_atual, emp.business_plan_liberado)}{" "}
              {usuario.papel === "admin" ? <BotaoLiberarBP empreendimentoId={id} liberado={emp.business_plan_liberado} /> : null}
            </p>
          ) : null}
          <ListaBusinessPlans empreendimentoId={id} planos={listaBP} podeCriar={usuario.papel !== "equipe"} />
        </section>
      ) : null}

      {membro && !verViabilidade ? (
        <section className={estilosE.secao}>
          <h2>Ferramentas</h2>
          <p>
            Um passo de cada vez: {verMercado ? "" : `o estudo de mercado abre na etapa ${ETAPA_MINIMA.mercado}, `}o estudo de
            viabilidade na etapa {ETAPA_MINIMA.viabilidade}, e o business plan depois que a viabilidade estiver acertada com a
            equipe.
          </p>
        </section>
      ) : null}

      <section className={estilosE.secao}>
        <h2>Quem participa</h2>
        <ul className={estilosE.participantes}>
          {lista.map((p) => (
            <li key={p.membro_id}>
              <span>
                {equipeOuAdmin ? <Link href={`/equipe/membros/${p.membro_id}`}>{p.nome || "Membro"}</Link> : p.nome || "Membro"}
                {" · "}
                {ROTULO_PAPEL_PARTICIPACAO[p.papel]}
                {p.percentual != null ? ` · ${Number(p.percentual).toLocaleString("pt-BR")}%` : ""}
              </span>
              {equipeOuAdmin ? (
                <BotaoRemover empreendimentoId={id} membroId={p.membro_id} nome={p.nome || "este membro"} />
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      {equipeOuAdmin ? (
        <>
          <section className={estilosE.secao}>
            <h2>Incluir participante</h2>
            <FormularioParticipante empreendimentoId={id} />
          </section>
          {usuario.papel === "admin" ? (
            <section className={estilosE.secao}>
              <h2>Conselho da Cúpula</h2>
              <CartaoConselho
                empreendimentoId={id}
                pauta={aberta ? { id: aberta.id, resumo: aberta.resumo, dataConselho: aberta.data_conselho, acessos } : null}
                analisados={conselho
                  .filter((c) => c.analisado_em)
                  .map((c) => ({ id: c.id, analisadoEm: c.analisado_em as string, parecer: c.parecer }))}
              />
            </section>
          ) : null}
          <section className={estilosE.secao}>
            <h2>Editar dados</h2>
            <FormularioEdicao empreendimentoId={id} dados={emp} />
          </section>
          {pendencias.length ? (
            <section className={estilosE.secao}>
              <h2>Pendências abertas</h2>
              <div className={estilosP.lista}>
                {pendencias.map((p) => (
                  <CartaoPendencia key={p.id} p={p} equipe={equipe} podeDelegar={usuario.papel === "admin"} />
                ))}
              </div>
            </section>
          ) : null}
        </>
      ) : (
        <>
          <section className={estilosE.secao}>
            <h2>Precisa mudar algo?</h2>
            <p>Os dados do empreendimento são mantidos pela equipe NEXIA. Peça aqui e acompanhe a resposta.</p>
            <FormularioSolicitacao empreendimentoId={id} />
          </section>
          {pendencias.length + historico.length ? (
            <section className={estilosE.secao}>
              <h2>Suas solicitações</h2>
              <ul className={estilosE.solicitacoes}>
                {[...pendencias, ...historico].map((p) => (
                  <li key={p.id}>
                    <strong>{p.titulo}</strong> · {STATUS[p.status]}
                    <small>{new Date(p.criadaEm).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</small>
                    {p.resposta ? <p>Resposta: {p.resposta}</p> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </>
  );
}
