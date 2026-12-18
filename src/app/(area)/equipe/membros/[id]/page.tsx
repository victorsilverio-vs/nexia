import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ResumoDossie } from "@/components/dossie/resumo";
import { ROTULO_PAPEL, type Papel, type PlanoAssinatura } from "@/lib/auth/papeis";
import { exigirUsuario } from "@/lib/auth/sessao";
import { carregarConsentimentos, carregarDossie, formatarData } from "@/lib/dossie/carregar";
import { TIPOS_CONSENTIMENTO } from "@/lib/dossie/perguntas";
import { dossieVazio, progresso, todosAnexos } from "@/lib/dossie/validacao";
import { ROTULO_PAPEL_PARTICIPACAO } from "@/lib/empreendimentos/do-dossie";
import { formatarWhatsapp } from "@/lib/membros/validacao";
import { CartaoRevisao } from "@/components/execucao/cartao-revisao";
import estilosExec from "@/components/execucao/execucao.module.css";
import { progresso as progressoPlano } from "@/lib/execucao/regras";
import { detalharItens } from "@/lib/execucao/servidor";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "../../../paginas.module.css";
import estilosEquipe from "../../equipe.module.css";
import { AcoesMembro } from "./acoes-membro";
import { EtapaDoMembro } from "./etapa";
import { FormularioPerfil } from "./formulario-perfil";
import { FormularioCondicao } from "./condicao";
import { QuadroCondicoes } from "@/components/condicoes/quadro";
import { carregarCondicoes } from "@/components/condicoes/servidor";
import { mesDoProximoVencimento } from "@/lib/assinatura/condicoes";
import { MarcarCupula } from "./cupula";
import { PainelAcordos } from "@/components/acordos/painel-equipe";
import { PainelIndicacao } from "@/components/indicacoes/painel-equipe";
import { carregarIndicacao } from "@/components/indicacoes/servidor";
import { carregarAcordos } from "@/lib/acordos/servidor";

export const metadata: Metadata = { title: "Membro" };

const ID_VALIDO = /^[0-9a-f-]{36}$/i;

export default async function PaginaMembro({ params }: { params: Promise<{ id: string }> }) {
  const usuario = await exigirUsuario(["admin", "equipe"]);
  const { id } = await params;
  if (!ID_VALIDO.test(id)) notFound();

  const supabase = await criarClienteServidor();
  const { data: perfil } = await supabase
    .from("perfis")
    .select("id, nome, email, whatsapp, papel, plano_assinatura, criado_em, convidado_em")
    .eq("id", id)
    .maybeSingle();
  if (!perfil) notFound();
  if (perfil.papel === "parceiro") redirect(`/equipe/parceiros/${id}`);

  const [dossie, consentimentos, { data: aceite }, { data: contratuais }, { data: participacoes }] = await Promise.all([
    carregarDossie(supabase, id),
    carregarConsentimentos(supabase, id),
    supabase
      .from("aceites_termo")
      .select("versao, aceito_em")
      .eq("perfil_id", id)
      .eq("termo", "adesao_membro")
      .order("aceito_em", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("dados_contratuais").select("condicao_promocional").eq("perfil_id", id).maybeSingle(),
    supabase.from("participacoes").select("papel, empreendimentos(id, nome, etapa_atual, ideia)").eq("membro_id", id),
  ]);
  const [itensPlano, { data: cupula }, acordos, indicacao, { data: etapaDefinida }] = await Promise.all([
    detalharItens(supabase, [perfil.id]).then((m) => m.get(perfil.id) ?? []),
    supabase.from("membros_cupula").select("perfil_id").eq("perfil_id", perfil.id).maybeSingle(),
    carregarAcordos(supabase, perfil.id),
    carregarIndicacao(supabase, perfil.id),
    supabase.from("etapas_dos_membros").select("etapa").eq("membro_id", perfil.id).maybeSingle(),
  ]);
  const [condicoes, { data: assinatura }] = await Promise.all([
    carregarCondicoes(supabase, perfil.id),
    supabase
      .from("assinaturas")
      .select("ciclo, asaas_assinatura_id")
      .eq("membro_id", perfil.id)
      .order("iniciada_em", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const planoResumo = progressoPlano(itensPlano.map((i) => i.status));
  const empreendimentos = (participacoes ?? []).flatMap((p) => {
    const e = p.empreendimentos as unknown as { id: string; nome: string; etapa_atual: number | null; ideia: boolean } | null;
    return e ? [{ ...e, papel: p.papel as keyof typeof ROTULO_PAPEL_PARTICIPACAO }] : [];
  });
  const etapaAutomatica = Math.max(1, ...empreendimentos.map((e) => e.etapa_atual ?? 1));

  // Links temporários (10 min) para baixar anexos.
  let links: Record<string, string> = {};
  const anexos = dossie ? todosAnexos(dossie.respostas) : [];
  if (anexos.length) {
    const { data } = await supabase.storage.from("dossie").createSignedUrls(
      anexos.map((a) => a.caminho),
      600,
    );
    links = Object.fromEntries(
      (data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path as string, d.signedUrl as string]),
    );
  }

  return (
    <>
      <Link href="/equipe" className={estilosEquipe.voltar}>
        ← Membros
      </Link>
      <h1 className={estilos.titulo}>{perfil.nome || perfil.email}</h1>

      <div className={estilosEquipe.blocos}>
        <div className={estilosEquipe.lista}>
          <section className="cartao">
            <h2>Cadastro</h2>
            <p className={estilosEquipe.detalhe}>
              {perfil.email}
              {perfil.whatsapp ? ` · ${formatarWhatsapp(perfil.whatsapp)}` : ""}
              <br />
              {ROTULO_PAPEL[perfil.papel as Papel]}
              {perfil.convidado_em ? ` · convidado em ${formatarData(perfil.convidado_em).slice(0, 10)}` : ""}
            </p>
            <FormularioPerfil
              membroId={perfil.id}
              nome={perfil.nome}
              whatsapp={formatarWhatsapp(perfil.whatsapp)}
              plano={perfil.plano_assinatura as PlanoAssinatura | null}
              papel={perfil.papel as Papel}
              podeMudarPapel={usuario.papel === "admin"}
            />
            {perfil.papel === "membro" ? (
              usuario.papel === "admin" ? (
                <MarcarCupula membroId={perfil.id} naCupula={Boolean(cupula)} />
              ) : cupula ? (
                <p className={estilosEquipe.detalhe}>Membro da Cúpula.</p>
              ) : null
            ) : null}
          </section>

          {perfil.papel === "membro" ? (
            <section className="cartao">
              <h2>Termo de Adesão</h2>
              <p className={estilosEquipe.detalhe}>
                {aceite ? (
                  <>
                    Aceito em {formatarData(aceite.aceito_em)} (versão {aceite.versao}).{" "}
                    <Link href={`/equipe/membros/${perfil.id}/termo`}>Ver o termo aceito</Link>
                  </>
                ) : (
                  "Ainda não aceito. O membro não consegue preencher o dossiê antes de aceitar."
                )}
              </p>
              <FormularioCondicao
                membroId={perfil.id}
                condicao={contratuais?.condicao_promocional ?? ""}
                bloqueado={Boolean(aceite)}
              />
            </section>
          ) : null}

          {perfil.papel === "membro" ? (
            <section className="cartao" id="acordos">
              <h2>Acordos comerciais</h2>
              <PainelAcordos perfilId={perfil.id} acordos={acordos} />
            </section>
          ) : null}

          {perfil.papel === "membro" ? (
            <section className="cartao" id="indicacao">
              <h2>Indicação e indicados</h2>
              <PainelIndicacao perfilId={perfil.id} dados={indicacao} />
            </section>
          ) : null}

          {perfil.papel === "membro" ? (
            <section className="cartao" id="condicoes">
              <h2>Condições da mensalidade</h2>
              <QuadroCondicoes
                perfilId={perfil.id}
                condicoes={condicoes}
                parceiro={false}
                admin={usuario.papel === "admin"}
                primeiroMes={mesDoProximoVencimento()}
                semMensalidade={!assinatura?.asaas_assinatura_id && assinatura?.ciclo !== "lancamento_3m"}
              />
            </section>
          ) : null}

          {perfil.papel === "membro" ? (
            <section className="cartao" id="etapa">
              <h2>Etapa do membro</h2>
              <EtapaDoMembro
                membroId={perfil.id}
                definida={etapaDefinida?.etapa ?? null}
                automatica={etapaAutomatica}
                admin={usuario.papel === "admin"}
              />
            </section>
          ) : null}

          {empreendimentos.length ? (
            <section className="cartao">
              <h2>Empreendimentos</h2>
              <ul className={estilosEquipe.detalhe}>
                {empreendimentos.map((e) => (
                  <li key={e.id}>
                    <Link href={`/empreendimentos/${e.id}`}>{e.nome}</Link> · {ROTULO_PAPEL_PARTICIPACAO[e.papel]}
                    {e.ideia ? " · pesquisa preliminar" : e.etapa_atual ? ` · etapa ${e.etapa_atual}` : " · etapa a definir"}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {dossie ? (
            <section className="cartao">
              <h2>Dossiê</h2>
              <p className={estilosEquipe.detalhe}>
                {dossie.status === "enviado"
                  ? `Enviado em ${formatarData(dossie.enviadoEm)}`
                  : dossieVazio(dossie.respostas)
                    ? "Ainda não começou"
                    : `Em preenchimento · ${progresso(dossie.respostas)}% · última alteração ${formatarData(dossie.atualizadoEm)}`}
              </p>
              {dossie.candidaturaHubEm ? (
                <p className={estilosEquipe.detalhe}>
                  <strong>Candidato a parceiro do Hub de Negócios</strong> desde{" "}
                  {formatarData(dossie.candidaturaHubEm).slice(0, 10)}
                </p>
              ) : null}
              <p className={estilosEquipe.detalhe}>
                Conversa com o Victor:{" "}
                {dossie.conversaAgendadaEm ? `agenda aberta em ${formatarData(dossie.conversaAgendadaEm)}` : "não agendada"}
              </p>
              <h3 className={estilosEquipe.detalhe}>Consentimentos</h3>
              <ul className={estilosEquipe.detalhe}>
                {(["lgpd", ...TIPOS_CONSENTIMENTO.map((c) => c.tipo)] as const).map((tipo) => {
                  const v = consentimentos[tipo];
                  const nome = {
                    lgpd: "Política de Privacidade",
                    conexoes: "Sugerir conexões",
                    mapa: "NEXIA Maps",
                    gravacao: "Gravação de reuniões",
                  }[tipo];
                  const valor = !v
                    ? "não respondido"
                    : tipo === "mapa" && v.aceito
                      ? `exibir ${v.opcao === "anonimo" ? "sem identificação" : "com nome do membro e do empreendimento"}`
                      : v.aceito
                        ? "autorizado"
                        : "não autorizado";
                  return (
                    <li key={tipo}>
                      {nome}: {valor}
                      {v ? ` (${formatarData(v.data).slice(0, 10)})` : ""}
                    </li>
                  );
                })}
              </ul>
              <AcoesMembro
                membroId={perfil.id}
                dossieEnviado={dossie.status === "enviado"}
                podeLiberarConversa={usuario.papel === "admin" && Boolean(dossie.conversaAgendadaEm)}
              />
              {usuario.papel === "admin" ? (
                <p className={estilosEquipe.detalhe}>
                  <Link href={`/mesa/planejamentos/${perfil.id}/dossie`}>Editar dossiê com o membro</Link>
                  {" · "}
                  <Link href={`/mesa/planejamentos/${perfil.id}`}>Planejamento</Link>
                </p>
              ) : null}
            </section>
          ) : null}
        </div>

        <div>
          {itensPlano.length ? (
            <section className={estilosExec.grupo}>
              <h2>Plano de ação</h2>
              <p className={estilosExec.legenda}>
                {planoResumo.confirmados} de {planoResumo.total} confirmados · {planoResumo.aguardando} aguardando confirmação ·{" "}
                {planoResumo.devolvidos} devolvido(s)
              </p>
              <div className={estilosExec.lista}>
                {itensPlano.map((i) => (
                  <CartaoRevisao key={i.id} membroId={perfil.id} item={i} />
                ))}
              </div>
            </section>
          ) : null}
          {dossie && !dossieVazio(dossie.respostas) ? (
            <ResumoDossie respostas={dossie.respostas} links={links} />
          ) : dossie ? (
            <p className={estilos.vazio}>O membro ainda não preencheu o dossiê.</p>
          ) : null}
        </div>
      </div>
    </>
  );
}
