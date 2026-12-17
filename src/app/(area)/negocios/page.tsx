import type { Metadata } from "next";
import Link from "next/link";
import { calcularComissao, faseDoNegocio, ROTULO_FASE, type Fase } from "@/lib/negocios/comissao";
import { ROTULO_STATUS_NEGOCIO, STATUS_ABERTOS, dataBR, ehStatus, hojeEmBrasilia, moeda, parado } from "@/lib/negocios/regras";
import {
  indicacoesComoCliente,
  listarNegocios,
  nomesDePessoas,
  pagosDe,
  perfilVS,
  recebimentosDe,
  type Negocio,
} from "@/lib/negocios/servidor";
import { RespostaCliente } from "./resposta-cliente";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { exigirUsuarioComTermo } from "@/lib/termos/servidor";
import { CartaoChavePix } from "@/components/pix/chave-pix";
import type { ChavePix } from "@/lib/pagamentos/pix";
import estilos from "../paginas.module.css";
import n from "./negocios.module.css";

export const metadata: Metadata = { title: "Negócios" };

const FILTROS = [
  { valor: "abertos", rotulo: "Em andamento" },
  { valor: "parados", rotulo: "Parados há +15 dias" },
  { valor: "comissao", rotulo: "Comissão a pagar" },
  { valor: "atrasadas", rotulo: "Comissão em atraso" },
  { valor: "diferenciada", rotulo: "Comissão diferenciada a decidir" },
  { valor: "conferir", rotulo: "Fechados a conferir" },
  { valor: "conferidos", rotulo: "Conferidos" },
  { valor: "todos", rotulo: "Todos" },
] as const;
type Filtro = (typeof FILTROS)[number]["valor"];

function filtrar(lista: Negocio[], f: Filtro, agora: Date, fases: Map<string, Fase>): Negocio[] {
  switch (f) {
    case "comissao":
      return lista.filter((x) => fases.get(x.id) === "comissao_a_pagar" || fases.get(x.id) === "comissao_atrasada");
    case "atrasadas":
      return lista.filter((x) => fases.get(x.id) === "comissao_atrasada");
    case "diferenciada":
      return lista.filter((x) => x.proposta_status === "pendente");
    case "abertos":
      return lista.filter((x) => STATUS_ABERTOS.includes(x.status));
    case "parados":
      return lista.filter((x) => parado(x.status, x.status_em, agora));
    case "conferir":
      return lista.filter((x) => x.status === "fechado" && !x.conferido_em);
    case "conferidos":
      return lista.filter((x) => Boolean(x.conferido_em));
    default:
      return lista;
  }
}

type PropsItem = { x: Negocio; nomes: Map<string, string>; papelNaLinha: string; agora: Date; fase: Fase; novo?: boolean };

function Item({ x, nomes, papelNaLinha, agora, fase, novo }: PropsItem) {
  const prestador = nomes.get(x.prestador_id) ?? "—";
  // Quem indicou não vê os Pix das outras partes: para ele, basta saber se o cliente já pagou.
  const rotuloFase =
    papelNaLinha === "indicador" && (fase === "comissao_a_pagar" || fase === "comissao_atrasada" || fase === "comissao_paga")
      ? "Cliente pagou"
      : ROTULO_FASE[fase];
  const indicador = x.indicador_id
    ? (nomes.get(x.indicador_id) ?? "—")
    : x.indicador_informado
      ? `${x.indicador_informado} (a confirmar)`
      : "Equipe NEXIA";
  return (
    <li>
      <Link href={`/negocios/${x.id}`} className={n.item}>
        <span>
          <strong>
            {x.cliente_nome} · {x.servico}
          </strong>
          <span className={n.detalhe}>
            {papelNaLinha === "prestador"
              ? `Indicado por ${indicador}`
              : papelNaLinha === "indicador"
                ? `Para ${prestador}`
                : `${indicador} → ${prestador}`}
            {" · "}indicado em {dataBR(x.indicado_em)}
            {x.valor_fechado ? ` · ${moeda(x.valor_fechado)}` : ""}
          </span>
        </span>
        <span className={n.selos}>
          {novo ? <span className={`etiqueta ${n.novo}`}>Nova</span> : null}
          {x.cliente_aceite === "pendente" ? <span className="etiqueta">Aguardando o aceite do cliente</span> : null}
          <span className="etiqueta">{ROTULO_STATUS_NEGOCIO[x.status]}</span>
          {x.status === "fechado" ? (
            <span className={`etiqueta ${fase === "comissao_atrasada" ? n.alerta : fase === "comissao_paga" ? n.ok : ""}`}>
              {rotuloFase}
            </span>
          ) : null}
          {x.proposta_status === "pendente" && papelNaLinha !== "indicador" ? (
            <span className="etiqueta">Comissão diferenciada em análise</span>
          ) : null}
          {parado(x.status, x.status_em, agora) ? <span className={`etiqueta ${n.alerta}`}>Atualizar andamento</span> : null}
          {x.status === "fechado" && papelNaLinha === "equipe" ? (
            <span className={`etiqueta ${x.conferido_em ? n.ok : ""}`}>{x.conferido_em ? "Conferido" : "A conferir"}</span>
          ) : null}
        </span>
      </Link>
    </li>
  );
}

/** Negócios e indicações: o que a pessoa recebeu, o que indicou; a equipe vê todos. */
export default async function PaginaNegocios({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const usuario = await exigirUsuarioComTermo();
  const equipe = usuario.papel === "admin" || usuario.papel === "equipe";
  const supabase = await criarClienteServidor();
  const lista = await listarNegocios(supabase);
  const ids = lista.map((x) => x.id);
  const [nomes, recebimentos, pagos, vs] = await Promise.all([
    nomesDePessoas(lista.flatMap((x) => [x.prestador_id, x.indicador_id])),
    recebimentosDe(supabase, ids),
    pagosDe(supabase, ids),
    perfilVS(supabase),
  ]);
  if (vs) nomes.set(vs, "VS Desenvolvimento Imobiliário");
  const agora = new Date();
  const hoje = hojeEmBrasilia();
  const fases = new Map<string, Fase>();
  for (const x of lista) {
    const rec = (recebimentos.get(x.id) ?? []).map((r) => ({ valor: r.valor, recebidoEm: r.recebido_em }));
    const comissao =
      x.status === "fechado" && x.valor_fechado && x.percentual_taxa !== null
        ? calcularComissao({
            recorrente: x.recorrente,
            valorFechado: x.valor_fechado,
            percentual: x.percentual_taxa,
            parteIndicadorPct: x.parte_indicador_pct ?? 0,
            recebimentos: rec,
            pago: pagos.get(x.id)?.total ?? 0,
          })
        : null;
    fases.set(x.id, faseDoNegocio(x.status, rec, comissao, hoje));
  }
  const { data: minhaChave } = await supabase
    .from("chaves_pix")
    .select("tipo, chave, titular")
    .eq("perfil_id", usuario.id)
    .maybeSingle();
  const chave = (minhaChave as ChavePix | null) ?? null;

  if (equipe) {
    const { f } = await searchParams;
    const filtro: Filtro = FILTROS.some((x) => x.valor === f) ? (f as Filtro) : "abertos";
    const visiveis = filtrar(lista, filtro, agora, fases);
    return (
      <>
        <h1 className={estilos.titulo}>Negócios</h1>
        <p className={n.intro}>
          Todas as indicações e negócios registrados. Quando o cliente paga, o prestador vê as chaves Pix e tem 3 dias úteis para
          pagar a comissão, dividida entre quem indicou e a VS. Ao conferir, a comissão congela.
        </p>
        <div className={n.acoes}>
          <Link className="botao botao-primario" href="/negocios/novo?cliente=externo">
            Indicar cliente externo
          </Link>
          <Link className="botao botao-primario" href="/negocios/novo?cliente=membro">
            Indicar um membro
          </Link>
        </div>
        {usuario.papel === "admin" ? <CartaoChavePix atual={chave} admin /> : null}
        <nav className={n.filtros} aria-label="Filtros">
          {FILTROS.map((x) => (
            <Link key={x.valor} href={`/negocios?f=${x.valor}`} aria-current={x.valor === filtro ? "page" : undefined}>
              {x.rotulo} ({filtrar(lista, x.valor, agora, fases).length})
            </Link>
          ))}
        </nav>
        {visiveis.length ? (
          <ul className={n.lista}>
            {visiveis.map((x) => (
              <Item
                key={x.id}
                x={x}
                nomes={nomes}
                papelNaLinha="equipe"
                agora={agora}
                fase={fases.get(x.id)!}
                novo={x.prestador_id === usuario.id && !x.visto_prestador_em}
              />
            ))}
          </ul>
        ) : (
          <p className={estilos.vazio}>Nada por aqui.</p>
        )}
      </>
    );
  }

  const recebidos = lista.filter((x) => x.prestador_id === usuario.id);
  const paraVoce = usuario.papel === "membro" ? await indicacoesComoCliente(supabase) : [];
  const indicados = lista.filter((x) => x.prestador_id !== usuario.id);
  const parados = recebidos.filter((x) => parado(x.status, x.status_em, agora)).length;

  return (
    <>
      <h1 className={estilos.titulo}>Negócios</h1>
      <p className={n.intro}>
        Quem indica registra a indicação aqui, e quem vai atender recebe na hora. A data do registro garante a origem do negócio.
        Quem atende informa cada passo; quando o cliente paga, a comissão vence em 3 dias úteis e quem indicou recebe a parte dele
        por Pix.
      </p>
      <div className={n.acoes}>
        <Link className="botao botao-primario" href="/negocios/novo?cliente=externo">
          Indicar cliente externo
        </Link>
        <Link className="botao botao-primario" href="/negocios/novo?cliente=membro">
          Indicar um membro
        </Link>
      </div>
      {paraVoce.length ? (
        <section className={n.secao} id="para-voce">
          <h2>Indicações para você</h2>
          <p className={n.intro}>Alguém da NEXIA indicou você para um parceiro. Seu contato só vai depois que você aceitar.</p>
          <ul className={n.lista}>
            {paraVoce.map((x) => (
              <li key={x.id} className={n.cartao}>
                <strong style={{ display: "block" }}>
                  {x.servico} com {x.prestador}
                </strong>
                <span className={n.detalhe}>
                  Indicado por {x.indicador} em {dataBR(x.indicado_em)}
                </span>
                {x.aceite === "pendente" ? (
                  <RespostaCliente id={x.id} prestador={x.prestador} />
                ) : (
                  <p className={n.detalhe}>
                    {x.aceite === "aceito"
                      ? `Você aceitou: quem vai atender já tem o seu contato.${
                          x.status && ehStatus(x.status) ? ` Andamento: ${ROTULO_STATUS_NEGOCIO[x.status]}.` : ""
                        }`
                      : "Você recusou esta indicação."}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <CartaoChavePix atual={chave} />
      {parados ? (
        <p className={estilos.aviso}>
          {parados === 1 ? "1 negociação está" : `${parados} negociações estão`} há mais de 15 dias sem atualização. O contrato
          pede a atualização a cada 15 dias.
        </p>
      ) : null}

      <section className={n.secao}>
        <h2>Indicações que recebi</h2>
        {recebidos.length ? (
          <ul className={n.lista}>
            {recebidos.map((x) => (
              <Item
                key={x.id}
                x={x}
                nomes={nomes}
                papelNaLinha="prestador"
                agora={agora}
                fase={fases.get(x.id)!}
                novo={!x.visto_prestador_em}
              />
            ))}
          </ul>
        ) : (
          <p className={estilos.vazio}>Nenhuma indicação recebida ainda.</p>
        )}
      </section>

      <section className={n.secao}>
        <h2>Indicações que fiz</h2>
        {indicados.length ? (
          <ul className={n.lista}>
            {indicados.map((x) => (
              <Item key={x.id} x={x} nomes={nomes} papelNaLinha="indicador" agora={agora} fase={fases.get(x.id)!} />
            ))}
          </ul>
        ) : (
          <p className={estilos.vazio}>Nenhuma indicação ainda. Conhece alguém que precisa de um parceiro da NEXIA? Indique.</p>
        )}
      </section>
    </>
  );
}
