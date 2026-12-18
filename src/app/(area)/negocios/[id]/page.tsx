import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatarPercentual } from "@/lib/acordos/acordo";
import { calcularComissao, faseDoNegocio, ROTULO_FASE } from "@/lib/negocios/comissao";
import { textoEvento } from "@/lib/negocios/eventos";
import { ROTULO_STATUS_NEGOCIO, SERVICOS_VS, dataBR, hojeEmBrasilia, moeda, parado } from "@/lib/negocios/regras";
import {
  BUCKET_NEGOCIOS,
  carregarNegocio,
  linhaDoTempo,
  nomesDePessoas,
  perfilVS,
  pessoasParaEquipe,
  recebimentosDe,
  servicosDaMinhaMatriz,
} from "@/lib/negocios/servidor";
import { situacaoDasPartes } from "@/lib/pagamentos/pix";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { exigirUsuarioComTermo } from "@/lib/termos/servidor";
import estilos from "../../paginas.module.css";
import { marcarVisto } from "../acoes";
import n from "../negocios.module.css";
import { RespostaPrestador } from "../resposta-prestador";
import { PainelPix, type DestinoPix, type PixRegistrado } from "./pagamento-pix";
import { Comprovante, DecisaoComissao, FormularioAndamento, PainelEquipe, Recebimentos } from "./paineis";

export const metadata: Metadata = { title: "Negócio" };

export default async function PaginaNegocio({ params }: { params: Promise<{ id: string }> }) {
  const usuario = await exigirUsuarioComTermo();
  const { id } = await params;
  const supabase = await criarClienteServidor();
  const x = await carregarNegocio(supabase, id);
  if (!x) notFound();

  const equipe = usuario.papel === "admin" || usuario.papel === "equipe";
  const prestador = x.prestador_id === usuario.id;
  const ehIndicador = x.indicador_id === usuario.id;
  if (prestador && !x.visto_prestador_em) await marcarVisto(x.id);

  const hoje = hojeEmBrasilia();
  const [vs, nomes, recebimentosMapa, eventos] = await Promise.all([
    perfilVS(supabase),
    nomesDePessoas([x.prestador_id, x.indicador_id]),
    recebimentosDe(supabase, [x.id]),
    linhaDoTempo(supabase, x.id),
  ]);
  const vsPrestadora = x.prestador_id === vs;
  const nomeDe = (pid: string | null) => (pid === vs ? "VS Desenvolvimento Imobiliário" : (nomes.get(pid ?? "") ?? "—"));
  const recebimentos = recebimentosMapa.get(x.id) ?? [];
  const indicador = x.indicador_id
    ? nomeDe(x.indicador_id)
    : x.indicador_informado
      ? `${x.indicador_informado} (informado pelo prestador; a equipe confere)`
      : "Equipe NEXIA";
  const podeEditar = equipe || (prestador && !x.conferido_em);

  // Pix já registrados (o RLS mostra a quem indicou só os dele).
  const { data: linhasPix } = await supabase
    .from("negocios_pagamentos")
    .select("id, destino, recebedor_id, valor, pago_em, comprovante, confirmado_em")
    .eq("negocio_id", x.id)
    .order("criado_em");
  const listaPix = (linhasPix ?? []) as {
    id: string;
    destino: "vs" | "indicador";
    recebedor_id: string | null;
    valor: number | string;
    pago_em: string;
    comprovante: string;
    confirmado_em: string | null;
  }[];
  const pagoTotal = listaPix.reduce((t, l) => t + Number(l.valor), 0);

  const comissao =
    x.status === "fechado" && x.valor_fechado && x.percentual_taxa !== null
      ? calcularComissao({
          recorrente: x.recorrente,
          valorFechado: x.valor_fechado,
          percentual: x.percentual_taxa,
          parteIndicadorPct: x.parte_indicador_pct ?? 0,
          recebimentos: recebimentos.map((r) => ({ valor: r.valor, recebidoEm: r.recebido_em })),
          pago: equipe || prestador ? pagoTotal : 0,
        })
      : null;
  const fase = faseDoNegocio(
    x.status,
    recebimentos.map((r) => ({ valor: r.valor, recebidoEm: r.recebido_em })),
    comissao,
    hoje,
  );
  const pendenteProposta = x.proposta_status === "pendente";
  const liberado = x.status === "fechado" && recebimentos.length > 0 && !pendenteProposta && comissao !== null;

  // Percentual da tabela para a prévia (só o prestador e a equipe consultam; é sigiloso).
  let percentualTabela: number | null = null;
  if ((prestador || equipe) && !vsPrestadora) {
    const { data } = await supabase.rpc("taxa_vigente", {
      p_prestador: x.prestador_id,
      p_servico: x.servico,
      p_data: x.indicado_em,
    });
    const linha = (Array.isArray(data) ? data[0] : data) as { percentual?: number | string } | null;
    percentualTabela = linha?.percentual !== undefined ? Number(linha.percentual) : null;
  } else if (vsPrestadora) {
    percentualTabela = 10;
  }

  let linkComprovante: string | null = null;
  if (x.comprovante && (prestador || equipe)) {
    const { data } = await supabase.storage.from(BUCKET_NEGOCIOS).createSignedUrl(x.comprovante, 3600);
    linkComprovante = data?.signedUrl ?? null;
  }

  const pessoas = equipe ? (await pessoasParaEquipe(supabase)).filter((p) => p.id !== x.prestador_id) : [];
  const sugestoes = vsPrestadora ? SERVICOS_VS : prestador ? await servicosDaMinhaMatriz(supabase, usuario.id) : [];

  // Pix: depois que o cliente paga, o prestador vê as chaves e registra cada Pix.
  let pix: PixRegistrado[] = [];
  let destinos: DestinoPix[] = [];
  if (comissao && (prestador || equipe || ehIndicador) && (liberado || listaPix.length)) {
    const assinados = listaPix.length
      ? ((
          await supabase.storage.from(BUCKET_NEGOCIOS).createSignedUrls(
            listaPix.map((l) => l.comprovante),
            3600,
          )
        ).data ?? [])
      : [];
    pix = listaPix.map((l, i) => ({
      id: l.id,
      destino: l.destino,
      valor: Number(l.valor),
      pagoEm: l.pago_em,
      confirmado: Boolean(l.confirmado_em),
      link: assinados[i]?.signedUrl ?? null,
      podeConfirmar: equipe || l.recebedor_id === usuario.id,
      podeApagar: prestador || equipe,
    }));
    if ((prestador || equipe) && liberado) {
      const { data: chaves } = await supabase.rpc("pix_do_negocio", { p_negocio: x.id });
      const partes = [
        ...(comissao.parteVS > 0 ? [{ destino: "vs" as const, devido: comissao.parteVS }] : []),
        ...(comissao.parteIndicador > 0 ? [{ destino: "indicador" as const, devido: comissao.parteIndicador }] : []),
      ];
      destinos = situacaoDasPartes(partes, pix).map((s) => {
        const c = (
          (chaves ?? []) as { destino: string; titular: string | null; tipo: string | null; chave: string | null }[]
        ).find((k) => k.destino === s.destino);
        return {
          destino: s.destino,
          nome: s.destino === "vs" ? "VS Desenvolvimento Imobiliário" : `Quem indicou (${nomeDe(x.indicador_id)})`,
          devido: s.devido,
          falta: s.falta,
          titular: c?.titular ?? null,
          tipo: c?.tipo ?? null,
          chave: c?.chave ?? null,
        };
      });
    }
  }

  const minhaParte = comissao && ehIndicador ? comissao.parteIndicador : 0;
  const recebidoPorMim = listaPix.filter((l) => l.recebedor_id === usuario.id).reduce((t, l) => t + Number(l.valor), 0);

  return (
    <>
      <p>
        <Link href="/negocios">← Negócios</Link>
      </p>
      <h1 className={estilos.titulo}>
        {x.cliente_nome} · {x.servico}
      </h1>
      {parado(x.status, x.status_em) && (prestador || equipe) ? (
        <p className={estilos.aviso}>Sem atualização há mais de 15 dias. Atualize o andamento abaixo.</p>
      ) : null}
      {fase === "comissao_atrasada" && (prestador || equipe) ? (
        <p className={estilos.aviso}>
          A comissão venceu em {dataBR(comissao?.venceEm)}. Pague por Pix e anexe o comprovante abaixo.
        </p>
      ) : null}
      {x.cliente_aceite === "pendente" ? (
        prestador || (vsPrestadora && usuario.papel === "admin") ? (
          <section className={n.cartao}>
            <p>
              <strong>{x.cliente_nome}</strong> é membro da NEXIA. Aceite a indicação para receber o contato; só então{" "}
              {x.cliente_nome} é avisado de que foi indicado. Se recusar, o negócio fica como perdido.
            </p>
            <RespostaPrestador id={x.id} cliente={x.cliente_nome} />
          </section>
        ) : (
          <p className={estilos.aviso}>Esperando quem atende aceitar a indicação. O cliente é avisado depois do aceite.</p>
        )
      ) : x.cliente_aceite === "recusado" ? (
        <p className={estilos.aviso}>Quem atende não aceitou esta indicação.</p>
      ) : null}
      {pendenteProposta && prestador ? (
        <p className={estilos.aviso}>Seu pedido de comissão diferenciada está com o Victor. O Pix libera depois da decisão.</p>
      ) : null}

      {usuario.papel === "admin" && pendenteProposta && x.percentual_proposto !== null ? (
        <DecisaoComissao
          id={x.id}
          percentualTabela={percentualTabela}
          proposto={x.percentual_proposto}
          motivo={x.motivo_proposta ?? ""}
        />
      ) : null}

      <section className={n.cartao}>
        <dl className={n.dados}>
          <dt>Situação</dt>
          <dd>
            {ROTULO_STATUS_NEGOCIO[x.status]} (desde {dataBR(x.status_em.slice(0, 10))})
            {x.status === "fechado"
              ? ` · ${prestador || equipe || fase === "aguardando_cliente" ? ROTULO_FASE[fase] : "Cliente pagou"}`
              : ""}
          </dd>
          <dt>{vsPrestadora ? "Para" : "Prestador"}</dt>
          <dd>{nomeDe(x.prestador_id)}</dd>
          <dt>Indicado por</dt>
          <dd>{indicador}</dd>
          <dt>Data da indicação</dt>
          <dd>{dataBR(x.indicado_em)}</dd>
          <dt>Contato do cliente</dt>
          <dd>
            {x.cliente_aceite === "pendente" ? "Aparece depois que a indicação for aceita" : x.cliente_contato || "—"}
            {x.cliente_membro_id ? " (membro da NEXIA)" : ""}
          </dd>
          {x.reuniao_em && x.status === "reuniao_marcada" ? (
            <>
              <dt>Reunião</dt>
              <dd>{dataBR(x.reuniao_em)}</dd>
            </>
          ) : null}
          {x.descricao ? (
            <>
              <dt>Observações</dt>
              <dd style={{ whiteSpace: "pre-wrap" }}>{x.descricao}</dd>
            </>
          ) : null}
          {x.status === "perdido" ? (
            <>
              <dt>Motivo</dt>
              <dd>{x.motivo_perda}</dd>
            </>
          ) : null}
          {x.status === "fechado" ? (
            <>
              <dt>Valor fechado</dt>
              <dd>
                {x.valor_fechado ? moeda(x.valor_fechado) : "—"} em {dataBR(x.fechado_em)}
                {x.recorrente ? " · cobrado por mensalidade" : ""}
              </dd>
              <dt>Previsão de recebimento</dt>
              <dd>{dataBR(x.previsao_recebimento)}</dd>
            </>
          ) : null}
          {comissao && (equipe || prestador) ? (
            <>
              <dt>Comissão</dt>
              <dd>
                {formatarPercentual(x.percentual_taxa!)}
                {x.percentual_manual !== null ? " (definida pela VS)" : ""}
                {pendenteProposta ? ` · pedido de ${formatarPercentual(x.percentual_proposto ?? 0)} em análise` : ""}
                {comissao.taxa > 0 ? ` = ${moeda(comissao.taxa)}` : x.recorrente ? " de cada mensalidade" : ""}
              </dd>
              {comissao.falta > 0 && comissao.venceEm ? (
                <>
                  <dt>Prazo</dt>
                  <dd className={n.prazo}>
                    Falta pagar {moeda(comissao.falta)} até {dataBR(comissao.venceEm)}
                  </dd>
                </>
              ) : null}
            </>
          ) : null}
          {comissao && ehIndicador && x.parte_indicador_pct ? (
            <>
              <dt>Sua parte</dt>
              <dd>
                {minhaParte > 0
                  ? `${moeda(minhaParte)}${recebidoPorMim > 0 ? ` · já recebeu ${moeda(recebidoPorMim)}` : ""}`
                  : x.recorrente
                    ? "Sai a cada mensalidade que o cliente pagar"
                    : "Sai quando o cliente pagar"}
              </dd>
            </>
          ) : null}
        </dl>
      </section>

      {podeEditar && (prestador || equipe) && (x.cliente_aceite !== "pendente" || equipe) ? (
        <FormularioAndamento
          id={x.id}
          status={x.status}
          servico={x.servico}
          descricao={x.descricao ?? ""}
          motivoPerda={x.motivo_perda ?? ""}
          valor={x.valor_fechado}
          fechadoEm={x.fechado_em ?? ""}
          hoje={hoje}
          sugestoes={sugestoes}
          reuniaoEm={x.reuniao_em ?? ""}
          previsao={x.previsao_recebimento ?? ""}
          recorrente={x.recorrente}
          percentualTabela={percentualTabela}
          parteIndicadorPct={vsPrestadora ? (x.indicador_id ? 100 : 0) : x.indicador_id ? 50 : 0}
          percentualProposto={x.percentual_proposto}
          motivoProposta={x.motivo_proposta ?? ""}
          propostaStatus={x.proposta_status}
          propostaComentario={x.proposta_comentario ?? ""}
          travado={!equipe && recebimentos.length > 0}
          vsPrestadora={vsPrestadora}
        />
      ) : null}

      {x.status === "fechado" ? (
        <Recebimentos
          id={x.id}
          lista={recebimentos.map((r) => ({ id: r.id, valor: r.valor, recebidoEm: r.recebido_em }))}
          podeRegistrar={equipe || (prestador && !x.conferido_em)}
          podeApagar={equipe || (prestador && !x.conferido_em)}
          recorrente={x.recorrente}
          previsao={x.previsao_recebimento}
          hoje={hoje}
        />
      ) : null}

      {(prestador && !vsPrestadora) || (equipe && x.comprovante) ? (
        <Comprovante id={x.id} prestadorId={x.prestador_id} link={linkComprovante} podeEnviar={prestador && !x.conferido_em} />
      ) : null}

      {comissao && (liberado || pix.length) && (prestador || equipe || (ehIndicador && pix.length)) ? (
        <PainelPix
          negocioId={x.id}
          prestadorId={x.prestador_id}
          destinos={destinos}
          pix={pix.filter((g) => prestador || equipe || g.destino === "indicador")}
          podePagar={prestador && liberado}
          hoje={hoje}
        />
      ) : null}

      <section className={n.cartao}>
        <h2>Histórico</h2>
        {eventos.length ? (
          <ol className={n.tempo}>
            {eventos.map((e) => (
              <li key={e.id}>
                <time dateTime={e.em}>{new Date(e.em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</time>
                <span>{textoEvento(e.tipo, e.dados ?? {})}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p>Nada registrado ainda.</p>
        )}
      </section>

      {equipe ? (
        <PainelEquipe
          id={x.id}
          pessoas={pessoas}
          indicadorId={x.indicador_id ?? ""}
          indicadoEm={x.indicado_em}
          percentualManual={x.percentual_manual}
          fechado={x.status === "fechado"}
          conferido={Boolean(x.conferido_em)}
          semIndicadorLigado={!x.indicador_id && Boolean(x.indicador_informado)}
          hoje={hoje}
        />
      ) : null}
    </>
  );
}
