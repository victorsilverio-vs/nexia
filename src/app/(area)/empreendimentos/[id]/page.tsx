import type { Metadata } from "next";
import Link from "next/link";
import { EtapaClicavel } from "./etapa";
import { notFound } from "next/navigation";
import { CartaoPendencia } from "@/components/pendencias/cartao";
import estilosP from "@/components/pendencias/pendencias.module.css";
import { podeCadastrarMembros } from "@/lib/auth/papeis";
import { TIPOLOGIAS } from "@/lib/dossie/perguntas";
import { ETAPAS, ROTULO_PAPEL_PARTICIPACAO } from "@/lib/empreendimentos/do-dossie";
import { carregarEquipe, carregarPendencias } from "@/lib/pendencias";
import { PAPEIS_DE_EMPREENDIMENTO, exigirUsuarioComTermo } from "@/lib/termos/servidor";
import { criarClienteServico } from "@/lib/supabase/servico";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { rotuloServico } from "@/lib/parceiros/perfil";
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
import { BotaoLiberarBP, FormularioEdicao, FormularioParticipante, FormularioSolicitacao } from "./formularios";
import {
  BotaoCancelarConvite,
  BotaoRemoverParticipante,
  Comentarios,
  ConvidarParticipante,
  TrocarDono,
  type Comentario,
} from "./participantes";

export const metadata: Metadata = { title: "Empreendimento" };

const ID_VALIDO = /^[0-9a-f-]{36}$/i;
const STATUS = { aberta: "Em análise", resolvida: "Atendida", recusada: "Não atendida" } as const;

export default async function PaginaEmpreendimento({ params }: { params: Promise<{ id: string }> }) {
  const usuario = await exigirUsuarioComTermo(PAPEIS_DE_EMPREENDIMENTO);
  const { id } = await params;
  if (!ID_VALIDO.test(id)) notFound();

  const supabase = await criarClienteServidor();
  const { data: emp } = await supabase
    .from("empreendimentos")
    .select(
      "id, nome, cidade, uf, bairro, area_terreno, tipologias, situacao_terreno, etapa_atual, business_plan_liberado, ideia, dono_id",
    )
    .eq("id", id)
    .maybeSingle();
  if (!emp) notFound();

  const equipeOuAdmin = podeCadastrarMembros(usuario.papel);
  // Só o dono (quem criou) altera os estudos e convida; os demais participantes leem e comentam.
  const souDono = emp.dono_id === usuario.id;
  const gerencia = souDono || equipeOuAdmin;
  // Membro: cada ferramenta aparece na sua etapa (o RLS garante o mesmo no banco).
  const membro = !equipeOuAdmin;
  const verMercado = !membro || membroPodeUsar("mercado", emp.etapa_atual, emp.business_plan_liberado);
  // Pesquisa preliminar só tem estudos de mercado: viabilidade e business plan ficam no empreendimento de verdade.
  const verViabilidade = !emp.ideia && (!membro || membroPodeUsar("viabilidade", emp.etapa_atual, emp.business_plan_liberado));
  const verBP = !emp.ideia && (!membro || membroPodeUsar("business_plan", emp.etapa_atual, emp.business_plan_liberado));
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
  const [{ data: comentariosBrutos }, { data: convitesBrutos }, { data: candidatosBrutos }] = await Promise.all([
    supabase
      .from("empreendimentos_comentarios")
      .select("id, autor_id, texto, criado_em")
      .eq("empreendimento_id", id)
      .order("criado_em"),
    gerencia
      ? supabase
          .from("empreendimentos_convites")
          .select("id, convidado_id, papel, criado_em")
          .eq("empreendimento_id", id)
          .eq("status", "pendente")
          .order("criado_em")
      : Promise.resolve({ data: [] as { id: string; convidado_id: string; papel: string; criado_em: string }[] }),
    gerencia ? supabase.rpc("candidatos_ao_empreendimento", { p_empreendimento: id }) : Promise.resolve({ data: [] }),
  ]);
  // Nomes de quem comentou e de quem foi convidado (as listas já vieram filtradas pelo RLS).
  const idsNomes = [
    ...new Set([
      ...(comentariosBrutos ?? []).map((c) => c.autor_id).filter((x): x is string => Boolean(x)),
      ...(convitesBrutos ?? []).map((c) => c.convidado_id),
    ]),
  ];
  const { data: pessoas } = idsNomes.length
    ? await criarClienteServico().from("perfis").select("id, nome").in("id", idsNomes)
    : { data: [] as { id: string; nome: string | null }[] };
  const nomeDe = new Map((pessoas ?? []).map((p) => [p.id, p.nome?.trim() || "Pessoa da NEXIA"]));
  const comentarios: Comentario[] = (comentariosBrutos ?? []).map((c) => ({
    id: c.id,
    autor: c.autor_id ? (nomeDe.get(c.autor_id) ?? "Pessoa da NEXIA") : "Ex-participante",
    texto: c.texto,
    criado_em: c.criado_em,
    meu: c.autor_id === usuario.id,
  }));
  const candidatos = (
    (candidatosBrutos ?? []) as {
      id: string;
      nome: string;
      tipo: string;
      empresa: string | null;
      servicos: string[];
      servicos_outro: string | null;
    }[]
  ).map((c) => {
    const especialidades = [...c.servicos.filter((x) => x !== "outro").map(rotuloServico), c.servicos_outro]
      .filter(Boolean)
      .join(", ");
    const detalhe = c.tipo === "parceiro" ? [c.empresa, especialidades].filter(Boolean).join(" · ") : "Membro";
    return { id: c.id, nome: c.nome, detalhe, busca: detalhe };
  });
  const local = [emp.bairro, [emp.cidade, emp.uf].filter(Boolean).join("/")].filter(Boolean).join(", ");
  const lista = (participantes ?? []) as {
    membro_id: string;
    nome: string;
    papel: keyof typeof ROTULO_PAPEL_PARTICIPACAO;
    percentual: number | null;
    dono: boolean;
    tipo: string;
  }[];
  const nomeDono = lista.find((p) => p.dono)?.nome;

  return (
    <>
      <Link href="/empreendimentos" className={estilosE.voltar}>
        ← Empreendimentos
      </Link>
      <h1 className={estilos.titulo}>{emp.nome}</h1>
      {emp.ideia ? (
        <p className={estilosE.aviso}>
          Pesquisa preliminar de mercado: ainda não é um empreendimento. Abra um estudo de mercado e, quando o empreendimento
          existir, mova a pesquisa para ele pela página do estudo.
          {membro ? "" : " A equipe também pode desmarcar a pesquisa em Editar dados para transformá-la no empreendimento."}
        </p>
      ) : null}

      {membro ? (
        <ol className={estilosE.etapas} aria-label="Etapas">
          {ETAPAS.map((e, i) => (
            <li
              key={e}
              title={`${i + 1}. ${e}`}
              className={
                emp.etapa_atual === i + 1
                  ? estilosE.atual
                  : emp.etapa_atual && i + 1 < emp.etapa_atual
                    ? estilosE.feita
                    : undefined
              }
            >
              {i + 1}
            </li>
          ))}
        </ol>
      ) : (
        <EtapaClicavel empreendimentoId={id} atual={emp.etapa_atual} etapas={ETAPAS} />
      )}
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
          <h2>Estudos de mercado</h2>
          {!membro && !membroPodeUsar("mercado", emp.etapa_atual, true) ? (
            <p className={estilosE.aviso}>O membro vê esta ferramenta a partir da etapa {ETAPA_MINIMA.mercado}.</p>
          ) : null}
          <ListaMercado empreendimentoId={id} estudos={listaMercado} podeCriar={gerencia} />
        </section>
      ) : null}

      {verViabilidade ? (
        <section className={estilosE.secao} id="viabilidade">
          <h2>Estudos de viabilidade</h2>
          {!membro && !membroPodeUsar("viabilidade", emp.etapa_atual, true) ? (
            <p className={estilosE.aviso}>O membro vê esta ferramenta a partir da etapa {ETAPA_MINIMA.viabilidade}.</p>
          ) : null}
          <ListaEstudos empreendimentoId={id} estudos={(estudos ?? []) as LinhaEstudo[]} podeCriar={gerencia} />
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
          <ListaBusinessPlans empreendimentoId={id} planos={listaBP} podeCriar={usuario.papel === "admin" || souDono} />
        </section>
      ) : null}

      {membro && !verViabilidade && !emp.ideia ? (
        <section className={estilosE.secao}>
          <h2>Ferramentas</h2>
          <p>
            Um passo de cada vez: {verMercado ? "" : `o estudo de mercado abre na etapa ${ETAPA_MINIMA.mercado}, `}o estudo de
            viabilidade na etapa {ETAPA_MINIMA.viabilidade}, e o business plan depois que a viabilidade estiver acertada com a
            equipe.
          </p>
        </section>
      ) : null}

      <section className={estilosE.secao} id="participantes">
        <h2>Quem participa</h2>
        {!gerencia ? (
          <p className={estilosE.ajuda}>
            Você participa como convidado: vê os estudos e comenta. Quem altera os estudos é{" "}
            {nomeDono || "quem criou o empreendimento"}.
          </p>
        ) : null}
        <ul className={estilosE.participantes}>
          {lista.map((p) => (
            <li key={p.membro_id}>
              <span>
                {equipeOuAdmin ? (
                  <Link href={p.tipo === "parceiro" ? `/equipe/parceiros/${p.membro_id}` : `/equipe/membros/${p.membro_id}`}>
                    {p.nome || "Membro"}
                  </Link>
                ) : (
                  p.nome || "Membro"
                )}
                {" · "}
                {ROTULO_PAPEL_PARTICIPACAO[p.papel]}
                {p.percentual != null ? ` · ${Number(p.percentual).toLocaleString("pt-BR")}%` : ""}
                {p.dono ? <span className={estilosE.etiquetaDono}>Dono</span> : null}
              </span>
              {!p.dono && gerencia ? (
                <BotaoRemoverParticipante empreendimentoId={id} membroId={p.membro_id} nome={p.nome || "este participante"} />
              ) : !p.dono && p.membro_id === usuario.id ? (
                <BotaoRemoverParticipante empreendimentoId={id} membroId={p.membro_id} nome="" sair />
              ) : null}
            </li>
          ))}
        </ul>
        {convitesBrutos?.length ? (
          <>
            <h3>Convites esperando resposta</h3>
            <ul className={estilosE.participantes}>
              {convitesBrutos.map((c) => (
                <li key={c.id}>
                  <span>
                    {nomeDe.get(c.convidado_id) ?? "Pessoa da NEXIA"} ·{" "}
                    {ROTULO_PAPEL_PARTICIPACAO[c.papel as keyof typeof ROTULO_PAPEL_PARTICIPACAO] ?? c.papel} · convidado em{" "}
                    {new Date(c.criado_em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                  </span>
                  <BotaoCancelarConvite empreendimentoId={id} conviteId={c.id} />
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </section>

      {gerencia ? (
        <section className={estilosE.secao}>
          <h2>Convidar participante</h2>
          <ConvidarParticipante empreendimentoId={id} candidatos={candidatos} />
        </section>
      ) : null}

      <section className={estilosE.secao} id="comentarios">
        <h2>Comentários</h2>
        <Comentarios empreendimentoId={id} comentarios={comentarios} ehAdmin={usuario.papel === "admin"} />
      </section>

      {equipeOuAdmin ? (
        <>
          <section className={estilosE.secao}>
            <h2>Incluir direto (equipe)</h2>
            <p className={estilosE.ajuda}>Inclui sem pedir aceite, pelo e-mail de quem já está na NEXIA.</p>
            <FormularioParticipante empreendimentoId={id} />
          </section>
          {usuario.papel === "admin" && lista.length ? (
            <section className={estilosE.secao}>
              <h2>Dono do empreendimento</h2>
              <TrocarDono
                empreendimentoId={id}
                participantes={lista.map((p) => ({ id: p.membro_id, nome: p.nome || "Participante" }))}
                atual={emp.dono_id}
              />
            </section>
          ) : null}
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
      ) : souDono ? (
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
      ) : null}
    </>
  );
}
