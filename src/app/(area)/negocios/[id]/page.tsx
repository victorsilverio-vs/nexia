import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ROTULO_STATUS_NEGOCIO, dataBR, dividirTaxa, hojeEmBrasilia, moeda, parado } from "@/lib/negocios/regras";
import {
  BUCKET_NEGOCIOS,
  carregarNegocio,
  nomesDePessoas,
  pessoasParaEquipe,
  servicosDaMinhaMatriz,
} from "@/lib/negocios/servidor";
import { formatarPercentual } from "@/lib/acordos/acordo";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { exigirUsuarioComTermo } from "@/lib/termos/servidor";
import estilos from "../../paginas.module.css";
import n from "../negocios.module.css";
import { Comprovante, FormularioAndamento, PainelEquipe } from "./paineis";
import { PainelPix, type DestinoPix, type PixRegistrado } from "./pagamento-pix";
import { situacaoDasPartes } from "@/lib/pagamentos/pix";

export const metadata: Metadata = { title: "Negócio" };

export default async function PaginaNegocio({ params }: { params: Promise<{ id: string }> }) {
  const usuario = await exigirUsuarioComTermo();
  const { id } = await params;
  const supabase = await criarClienteServidor();
  const x = await carregarNegocio(supabase, id);
  if (!x) notFound();

  const equipe = usuario.papel === "admin" || usuario.papel === "equipe";
  const prestador = x.prestador_id === usuario.id;
  const nomes = await nomesDePessoas([x.prestador_id, x.indicador_id]);
  const indicador = x.indicador_id
    ? (nomes.get(x.indicador_id) ?? "—")
    : x.indicador_informado
      ? `${x.indicador_informado} (informado pelo prestador; a equipe confere)`
      : "Equipe NEXIA";
  const podeEditar = equipe || (prestador && !x.conferido_em);
  const divisao =
    x.status === "fechado" && x.valor_fechado && x.percentual_taxa !== null
      ? dividirTaxa(x.valor_fechado, x.percentual_taxa, x.parte_indicador_pct ?? 0)
      : null;

  let linkComprovante: string | null = null;
  if (x.comprovante && (prestador || equipe)) {
    const { data } = await supabase.storage.from(BUCKET_NEGOCIOS).createSignedUrl(x.comprovante, 3600);
    linkComprovante = data?.signedUrl ?? null;
  }

  let pessoas: { id: string; nome: string }[] = [];
  if (equipe) {
    pessoas = (await pessoasParaEquipe(supabase)).filter((p) => p.id !== x.prestador_id);
  }
  const sugestoes = prestador ? await servicosDaMinhaMatriz(supabase, usuario.id) : [];

  // Taxa paga por Pix direto: depois da conferência, o prestador vê as chaves e registra cada Pix.
  const indicador_ = x.indicador_id === usuario.id;
  let pix: PixRegistrado[] = [];
  let destinos: DestinoPix[] = [];
  if (divisao && x.conferido_em && (prestador || equipe || indicador_)) {
    const { data: linhas } = await supabase
      .from("negocios_pagamentos")
      .select("id, destino, recebedor_id, valor, pago_em, comprovante, confirmado_em")
      .eq("negocio_id", x.id)
      .order("criado_em");
    const lista = (linhas ?? []) as {
      id: string;
      destino: "vs" | "indicador";
      recebedor_id: string | null;
      valor: number | string;
      pago_em: string;
      comprovante: string;
      confirmado_em: string | null;
    }[];
    const assinados = lista.length
      ? ((
          await supabase.storage.from(BUCKET_NEGOCIOS).createSignedUrls(
            lista.map((l) => l.comprovante),
            3600,
          )
        ).data ?? [])
      : [];
    pix = lista.map((l, i) => ({
      id: l.id,
      destino: l.destino,
      valor: Number(l.valor),
      pagoEm: l.pago_em,
      confirmado: Boolean(l.confirmado_em),
      link: assinados[i]?.signedUrl ?? null,
      podeConfirmar: equipe || l.recebedor_id === usuario.id,
      podeApagar: prestador || equipe,
    }));
    if (prestador || equipe) {
      const { data: chaves } = await supabase.rpc("pix_do_negocio", { p_negocio: x.id });
      const partes = [
        { destino: "vs" as const, devido: divisao.parteVS },
        ...(divisao.parteIndicador > 0 ? [{ destino: "indicador" as const, devido: divisao.parteIndicador }] : []),
      ];
      const situacao = situacaoDasPartes(partes, pix);
      destinos = situacao.map((s) => {
        const c = (
          (chaves ?? []) as { destino: string; titular: string | null; tipo: string | null; chave: string | null }[]
        ).find((k) => k.destino === s.destino);
        return {
          destino: s.destino,
          nome:
            s.destino === "vs" ? "VS Desenvolvimento Imobiliário" : `Quem indicou (${nomes.get(x.indicador_id ?? "") ?? "—"})`,
          devido: s.devido,
          falta: s.falta,
          titular: c?.titular ?? null,
          tipo: c?.tipo ?? null,
          chave: c?.chave ?? null,
        };
      });
    }
  }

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

      <section className={n.cartao}>
        <dl className={n.dados}>
          <dt>Situação</dt>
          <dd>
            {ROTULO_STATUS_NEGOCIO[x.status]} (desde {dataBR(x.status_em.slice(0, 10))})
            {x.status === "fechado" ? (x.conferido_em ? " · conferido pela equipe" : " · aguardando conferência da equipe") : ""}
          </dd>
          <dt>Prestador</dt>
          <dd>{nomes.get(x.prestador_id) ?? "—"}</dd>
          <dt>Indicado por</dt>
          <dd>{indicador}</dd>
          <dt>Data da indicação</dt>
          <dd>{dataBR(x.indicado_em)}</dd>
          <dt>Contato do cliente</dt>
          <dd>{x.cliente_contato || "—"}</dd>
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
              </dd>
            </>
          ) : null}
          {divisao && (equipe || prestador) ? (
            <>
              <dt>Taxa de Negócio</dt>
              <dd>
                {formatarPercentual(x.percentual_taxa!)} = {moeda(divisao.taxa)}
                {x.percentual_manual !== null ? " (ajustada pela equipe)" : ""}
              </dd>
            </>
          ) : null}
          {divisao && (equipe || x.indicador_id === usuario.id) && divisao.parteIndicador > 0 ? (
            <>
              <dt>{x.indicador_id === usuario.id ? "Sua parte" : "Parte de quem indicou"}</dt>
              <dd>
                {moeda(divisao.parteIndicador)}
                {x.indicador_id === usuario.id ? " (o prestador paga por Pix na sua chave depois que a equipe conferir)" : ""}
              </dd>
            </>
          ) : null}
        </dl>
        {x.status === "fechado" ? (
          <p className={n.dica}>
            A taxa incide sobre o valor efetivamente recebido do cliente, a cada pagamento (contrato, cláusula 6.2). Depois que a
            equipe confere, o prestador paga cada parte por Pix direto e anexa os comprovantes.
          </p>
        ) : null}
      </section>

      {podeEditar && (prestador || equipe) ? (
        <FormularioAndamento
          id={x.id}
          status={x.status}
          servico={x.servico}
          descricao={x.descricao ?? ""}
          motivoPerda={x.motivo_perda ?? ""}
          valor={x.valor_fechado}
          fechadoEm={x.fechado_em ?? ""}
          hoje={hojeEmBrasilia()}
          sugestoes={sugestoes}
        />
      ) : null}

      {prestador || (equipe && x.comprovante) ? (
        <Comprovante id={x.id} prestadorId={x.prestador_id} link={linkComprovante} podeEnviar={prestador && !x.conferido_em} />
      ) : null}

      {divisao && x.conferido_em && (prestador || equipe || (indicador_ && pix.length)) ? (
        <PainelPix
          negocioId={x.id}
          prestadorId={x.prestador_id}
          destinos={destinos}
          pix={pix.filter((g) => prestador || equipe || g.destino === "indicador")}
          podePagar={prestador}
          hoje={hojeEmBrasilia()}
        />
      ) : null}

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
          hoje={hojeEmBrasilia()}
        />
      ) : null}
    </>
  );
}
