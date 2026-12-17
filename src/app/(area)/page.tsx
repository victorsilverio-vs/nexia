import Link from "next/link";
import { ROTULO_PLANO } from "@/lib/auth/papeis";
import { exigirUsuarioComTermo } from "@/lib/termos/servidor";
import { carregarDossie, formatarData } from "@/lib/dossie/carregar";
import { BotaoConversa } from "./dossie/conversa";
import { dossieVazio, progresso } from "@/lib/dossie/validacao";
import { progresso as progressoPlano } from "@/lib/execucao/regras";
import { detalharItens } from "@/lib/execucao/servidor";
import { carregarSalas, proximaDaSala } from "@/lib/encontros";
import { linkAgendamento } from "@/lib/site";
import { ROTULO_STATUS_NEGOCIO, ehStatus } from "@/lib/negocios/regras";
import { contarIndicacoesNovas, indicacoesComoCliente } from "@/lib/negocios/servidor";
import { ConvitesEmpreendimento, type ConvitePendente } from "./empreendimentos/[id]/participantes";
import { CartaoIndicacoes } from "@/components/indicacoes/cartao-inicio";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "./paginas.module.css";

function contarAbertas(supabase: Awaited<ReturnType<typeof criarClienteServidor>>, de: string | null) {
  const q = supabase.from("pendencias").select("id", { count: "exact", head: true }).eq("status", "aberta");
  return de ? q.eq("atribuida_a", de) : q.is("atribuida_a", null);
}

export default async function Inicio({ searchParams }: { searchParams: Promise<{ acesso?: string }> }) {
  const usuario = await exigirUsuarioComTermo();
  const { acesso } = await searchParams;
  const primeiroNome = usuario.nome.split(" ")[0];
  const dossie = usuario.papel === "membro" ? await carregarDossie(await criarClienteServidor(), usuario.id) : null;
  const agenda = linkAgendamento();
  const supabase = await criarClienteServidor();
  const membro = usuario.papel === "membro";
  const parceiro = usuario.papel === "parceiro";
  const { data: perfilHub } = parceiro
    ? await supabase.from("parceiros").select("visivel, nome_publico").eq("perfil_id", usuario.id).maybeSingle()
    : { data: null };
  const [{ data: emps }, { count: abertas }, itensPlano, { count: paraConfirmar }, { count: naPauta }] = await Promise.all([
    usuario.papel === "membro"
      ? supabase.from("empreendimentos").select("id, nome").order("criado_em").limit(5)
      : Promise.resolve({ data: null }),
    usuario.papel === "membro" || parceiro
      ? Promise.resolve({ count: 0 })
      : contarAbertas(supabase, usuario.papel === "admin" ? null : usuario.id),
    membro ? detalharItens(supabase, [usuario.id]).then((m) => m.get(usuario.id) ?? []) : Promise.resolve([]),
    membro || parceiro
      ? Promise.resolve({ count: 0 })
      : supabase.from("execucao_itens").select("id", { count: "exact", head: true }).eq("status", "feito_membro"),
    usuario.papel === "admin"
      ? supabase
          .from("notas")
          .select("id", { count: "exact", head: true })
          .in("tipo", ["duvida", "necessidade"])
          .is("discutida_em", null)
      : Promise.resolve({ count: 0 }),
  ]);
  // Acordo comercial esperando o aceite da própria pessoa (o RLS só devolve os dela já enviados).
  const { count: acordoPendente } =
    membro || parceiro
      ? await supabase.from("acordos_comerciais").select("id", { count: "exact", head: true }).eq("status", "enviado")
      : { count: 0 };
  const indicacoesNovas = usuario.papel === "equipe" ? 0 : await contarIndicacoesNovas(supabase, usuario.id);
  const comoCliente = membro ? await indicacoesComoCliente(supabase) : [];
  const convites =
    membro || parceiro ? (((await supabase.rpc("meus_convites_empreendimento")).data ?? []) as ConvitePendente[]) : [];
  const aResponder = comoCliente.filter((x) => x.aceite === "pendente").length;
  // Depois do aceite, a indicação continua no Início enquanto o negócio está em andamento.
  const acompanhando = comoCliente.filter((x) => x.aceite === "aceito" && x.status !== "perdido" && x.status !== "fechado");
  const plano = progressoPlano(itensPlano.map((i) => i.status));
  const salas = parceiro ? [] : await carregarSalas(supabase);
  const cartaoEncontros = salas.length ? (
    <section className="cartao">
      <h2>Encontros</h2>
      <ul className={estilos.encontros}>
        {salas.map((s) => (
          <li key={s.tipo}>
            <strong>{s.nome}</strong>
            {proximaDaSala(s) ? <span>Próximo: {proximaDaSala(s)}</span> : null}
            {s.quando ? <span>{s.quando}</span> : null}
            {s.link ? (
              <a href={s.link} target="_blank" rel="noreferrer noopener" className="botao">
                Entrar na sala
              </a>
            ) : (
              <span>Link em breve.</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  ) : null;

  return (
    <>
      {acesso === "negado" ? (
        <p className={estilos.aviso} role="alert">
          Essa área não está disponível para o seu perfil.
        </p>
      ) : null}

      <h1 className={estilos.titulo}>{primeiroNome ? `Olá, ${primeiroNome}.` : "Olá."}</h1>

      {indicacoesNovas ? (
        <section className="cartao" style={{ marginBottom: 16 }}>
          <h2>{indicacoesNovas === 1 ? "Você recebeu uma indicação" : `Você recebeu ${indicacoesNovas} indicações`}</h2>
          <p>Entre em contato com o cliente e registre cada passo no negócio: contato, reunião, proposta e fechamento.</p>
          <p>
            <Link className="botao botao-primario" href="/negocios">
              Ver em Negócios
            </Link>
          </p>
        </section>
      ) : null}

      {convites.length ? <ConvitesEmpreendimento convites={convites} /> : null}

      {aResponder ? (
        <section className="cartao" style={{ marginBottom: 16 }}>
          <h2>{aResponder === 1 ? "Indicaram você para um parceiro" : `Indicaram você para ${aResponder} parceiros`}</h2>
          <p>Seu contato só vai para quem vai atender depois que você aceitar.</p>
          <p>
            <Link className="botao botao-primario" href="/negocios#para-voce">
              Responder
            </Link>
          </p>
        </section>
      ) : null}

      {acompanhando.length ? (
        <section className="cartao" style={{ marginBottom: 16 }}>
          <h2>Parceiros que vão atender você</h2>
          <ul>
            {acompanhando.slice(0, 3).map((x) => (
              <li key={x.id}>
                {x.servico} com {x.prestador}
                {x.status && ehStatus(x.status) ? `: ${ROTULO_STATUS_NEGOCIO[x.status].toLowerCase()}` : ""}
              </li>
            ))}
          </ul>
          <p>
            <Link className="botao" href="/negocios#para-voce">
              Acompanhar
            </Link>
          </p>
        </section>
      ) : null}

      {acordoPendente ? (
        <section className="cartao" style={{ marginBottom: 16 }}>
          <h2>Acordo comercial esperando o seu aceite</h2>
          <p>
            A NEXIA registrou condições comerciais específicas para você. Leia e, se estiver de acordo, aceite com o código
            enviado ao seu e-mail.
          </p>
          <Link href="/acordos" className="botao botao-primario">
            Ver acordo
          </Link>
        </section>
      ) : null}

      {parceiro ? (
        <div className={estilos.grade}>
          <section className="cartao">
            <h2>Seu perfil no Hub</h2>
            <p>
              {perfilHub?.visivel
                ? "Publicado: os membros da NEXIA já veem você na vitrine de parceiros. Mantenha serviços e contatos em dia."
                : perfilHub
                  ? "Salvo. A equipe NEXIA revisa e publica no Hub."
                  : "Preencha o seu perfil: serviços, regiões, condição especial para membros e contatos."}
            </p>
            <Link href="/perfil" className="botao botao-primario">
              {perfilHub ? "Editar perfil" : "Preencher perfil"}
            </Link>
          </section>
          <section className="cartao">
            <h2>Hub de Parceiros</h2>
            <p>Veja a vitrine de parceiros como os membros veem.</p>
            <Link href="/parceiros" className="botao">
              Abrir
            </Link>
          </section>
          <CartaoIndicacoes supabase={supabase} />
          <section className="cartao">
            <h2>Termo de Parceria</h2>
            <p>Sua cópia do termo aceito, com o registro do aceite.</p>
            <Link href="/termo" className="botao">
              Ver termo
            </Link>
          </section>
        </div>
      ) : usuario.papel === "membro" ? (
        <div className={estilos.grade}>
          <section className="cartao">
            <h2>Seu dossiê</h2>
            {dossie?.status === "enviado" ? (
              <>
                <p>
                  Enviado em {formatarData(dossie.enviadoEm).slice(0, 10)}. Próximo passo: o seu plano de ação. Você recebe um
                  e-mail quando ele estiver pronto.
                </p>
                {agenda && !dossie.conversaAgendadaEm ? (
                  <BotaoConversa agenda={agenda} />
                ) : (
                  <Link href="/dossie" className="botao">
                    Ver respostas
                  </Link>
                )}
              </>
            ) : dossie?.candidaturaHubEm ? (
              <>
                <p>Sua candidatura ao Hub de Negócios foi registrada. O próximo passo é a conversa com o Victor.</p>
                <Link href="/dossie" className="botao botao-primario">
                  Ver candidatura
                </Link>
              </>
            ) : dossie && !dossieVazio(dossie.respostas) ? (
              <>
                <p>{progresso(dossie.respostas)}% preenchido. Suas respostas ficam salvas: continue de onde parou.</p>
                <Link href="/dossie" className="botao botao-primario">
                  Continuar dossiê
                </Link>
              </>
            ) : (
              <>
                <p>
                  É por ele que começamos: você, seu momento e seus empreendimentos. Reserve uns 30 minutos; dá para fazer aos
                  poucos.
                </p>
                <Link href="/dossie" className="botao botao-primario">
                  Começar dossiê
                </Link>
              </>
            )}
          </section>
          {plano.total ? (
            <section className="cartao">
              <h2>Seu plano de ação</h2>
              <p>
                {plano.confirmados} de {plano.total} itens confirmados
                {plano.devolvidos ? `; ${plano.devolvidos} voltou para ajuste` : ""}.
              </p>
              <Link href="/planejamento#titulo-execucao" className="botao botao-primario">
                Abrir o plano
              </Link>
            </section>
          ) : null}
          {emps?.length ? (
            <section className="cartao">
              <h2>{emps.length > 1 ? "Seus empreendimentos" : "Seu empreendimento"}</h2>
              <p>{emps.map((e) => e.nome).join(", ")}</p>
              <Link href={emps.length > 1 ? "/empreendimentos" : `/empreendimentos/${emps[0].id}`} className="botao">
                Abrir
              </Link>
            </section>
          ) : null}
          {cartaoEncontros}
          <CartaoIndicacoes supabase={supabase} />
          {usuario.planoAssinatura ? (
            <section className="cartao">
              <h2>Seu plano</h2>
              <p>{ROTULO_PLANO[usuario.planoAssinatura]}</p>
            </section>
          ) : null}
        </div>
      ) : (
        <div className={estilos.grade}>
          <section className="cartao">
            <h2>Membros</h2>
            <p>Cadastro e acompanhamento dos membros.</p>
            <Link href="/equipe" className="botao">
              Abrir
            </Link>
          </section>
          <section className="cartao">
            <h2>Parceiros</h2>
            <p>Cadastro dos parceiros e publicação no Hub.</p>
            <Link href="/equipe/parceiros" className="botao">
              Abrir
            </Link>
          </section>
          {usuario.papel === "equipe" ? (
            <section className="cartao">
              <h2>Pendências</h2>
              <p>{abertas ? `${abertas} delegada(s) a você.` : "Nada delegado a você agora."}</p>
              <Link href="/equipe/pendencias" className="botao botao-primario">
                Abrir
              </Link>
            </section>
          ) : null}
          <section className="cartao">
            <h2>Confirmar itens</h2>
            <p>
              {paraConfirmar
                ? `${paraConfirmar} item(ns) concluído(s) pelos membros esperando confirmação.`
                : "Nenhum item esperando confirmação."}
            </p>
            <Link href="/equipe/execucao" className="botao">
              Abrir
            </Link>
          </section>
          {usuario.papel === "admin" ? (
            <section className="cartao">
              <h2>Pré-pauta do Board</h2>
              <p>{naPauta ? `${naPauta} dúvida(s) ou necessidade(s) em aberto.` : "Nenhuma dúvida ou necessidade em aberto."}</p>
              <Link href="/mesa/board" className="botao">
                Abrir
              </Link>
            </section>
          ) : null}
          {cartaoEncontros}
          {usuario.papel === "admin" ? (
            <section className="cartao">
              <h2>Mesa do Victor</h2>
              <p>{abertas ? `${abertas} pendência(s) esperando por você.` : "Nada esperando por você."}</p>
              <Link href="/mesa" className="botao botao-primario">
                Abrir a Mesa
              </Link>
            </section>
          ) : null}
        </div>
      )}
    </>
  );
}
