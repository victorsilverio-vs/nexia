import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirUsuarioComTermo } from "@/lib/termos/servidor";
import {
  BUCKET_OPORTUNIDADES,
  REGRA_PROTECAO,
  ROTULO_FASE,
  TIPOS,
  descreverDados,
  ehTipo,
  fase,
  temSelo,
  type Anexo,
  type Oportunidade,
} from "@/lib/oportunidades/regras";
import { criarClienteServico } from "@/lib/supabase/servico";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "../../paginas.module.css";
import o from "../oportunidades.module.css";
import { Anexos, DecisaoAdmin, RenovarEncerrar, ResponderInteresse, TenhoInteresse } from "./botoes";

export const metadata: Metadata = { title: "Oportunidade" };

const dataBR = (d: string) => new Date(d).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
const STATUS_INTERESSE = { enviado: "Esperando resposta", aceito: "Aceito", recusado: "Recusado" } as Record<string, string>;

export default async function PaginaOportunidade({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ salva?: string }>;
}) {
  const usuario = await exigirUsuarioComTermo(["admin", "equipe", "membro", "parceiro"]);
  const { id } = await params;
  const { salva } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("oportunidades")
    .select(
      "id, autor_id, tipo, titulo, resumo, uf, cidade, bairro, dados, status, nota_admin, preferencia_ate, expira_em, criada_em",
    )
    .eq("id", id)
    .maybeSingle();
  if (!data || !ehTipo(data.tipo)) notFound();
  const op = data as Oportunidade;
  const autor = op.autor_id === usuario.id;
  const admin = usuario.papel === "admin";
  const equipe = admin || usuario.papel === "equipe";
  const f = fase(op);

  // O RLS só devolve os dados privados ao autor, à equipe/admin e a quem teve o interesse aceito.
  const [{ data: priv }, { data: interesses }] = await Promise.all([
    supabase.from("oportunidades_privado").select("endereco, link_mapa, anexos").eq("oportunidade_id", id).maybeSingle(),
    supabase
      .from("oportunidades_interesses")
      .select("id, interessado_id, mensagem, status, criado_em")
      .eq("oportunidade_id", id)
      .order("criado_em"),
  ]);
  const anexos = ((priv?.anexos ?? []) as Anexo[]).filter((a) => a?.caminho);
  const links: Record<string, string> = {};
  if (anexos.length) {
    const { data: assinados } = await supabase.storage.from(BUCKET_OPORTUNIDADES).createSignedUrls(
      anexos.map((a) => a.caminho),
      60 * 60,
    );
    for (const s of assinados ?? []) if (s.path && s.signedUrl) links[s.path] = s.signedUrl;
  }
  const meuInteresse = (interesses ?? []).find((i) => i.interessado_id === usuario.id);

  // Nomes: o autor vê quem se interessou; a equipe vê todos; o interessado aceito vê quem ofereceu.
  const ids = new Set<string>();
  if (autor || equipe) for (const i of interesses ?? []) ids.add(i.interessado_id);
  if (equipe || meuInteresse?.status === "aceito") ids.add(op.autor_id);
  const { data: pessoas } = ids.size
    ? await criarClienteServico()
        .from("perfis")
        .select("id, nome, email, whatsapp, papel")
        .in("id", [...ids])
    : { data: [] };
  const pessoa = new Map((pessoas ?? []).map((p) => [p.id, p]));
  const autorPerfil = pessoa.get(op.autor_id);

  const podeInteressar =
    !autor && !meuInteresse && (f === "na_vitrine" || (admin && f === "preferencia_vs")) && usuario.papel !== "equipe";

  return (
    <>
      <Link href="/oportunidades">← Oportunidades</Link>
      <div className={o.etiquetas} style={{ marginTop: 16 }}>
        <span className={o.etiqueta}>{TIPOS[op.tipo].rotulo}</span>
        {temSelo(op) ? <span className={o.selo}>Informação completa</span> : null}
        {autor || equipe ? <span className={o.etiqueta}>{ROTULO_FASE[f]}</span> : null}
      </div>
      <h1 className={estilos.titulo}>{op.titulo}</h1>
      <p className={o.detalhe}>
        {[op.bairro, `${op.cidade}/${op.uf}`].filter(Boolean).join(", ")}
        {op.expira_em && f === "na_vitrine" ? ` · na vitrine até ${dataBR(op.expira_em)}` : ""}
      </p>
      {salva ? (
        <p className={o.ok} role="status">
          Enviada para análise. Você recebe a resposta por e-mail.
        </p>
      ) : null}

      {(autor || equipe) && op.nota_admin && (f === "pedido_ajuste" || f === "recusada" || f === "encerrada") ? (
        <p className={o.aviso} style={{ marginTop: 16 }}>
          <strong>Nota do Victor:</strong> {op.nota_admin}
        </p>
      ) : null}

      <section className="cartao" style={{ marginTop: 16 }}>
        <p className={o.texto}>{op.resumo}</p>
        <dl className={o.dados}>
          {descreverDados(op.tipo, op.dados).map((d) => (
            <div key={d.rotulo} style={{ display: "contents" }}>
              <dt>{d.rotulo}</dt>
              <dd>{d.valor}</dd>
            </div>
          ))}
        </dl>
      </section>

      {priv ? (
        <section className="cartao" style={{ marginTop: 16 }}>
          <h2>Localização e documentos</h2>
          {priv.endereco ? <p>Endereço: {priv.endereco}</p> : null}
          {priv.link_mapa ? (
            <p>
              <a href={priv.link_mapa} target="_blank" rel="noreferrer noopener">
                Ver no mapa
              </a>
            </p>
          ) : null}
          <Anexos id={id} anexos={anexos} links={links} editavel={autor && (f === "em_analise" || f === "pedido_ajuste")} />
        </section>
      ) : null}

      {equipe && autorPerfil ? (
        <p className={o.detalhe} style={{ marginTop: 16 }}>
          Oferecida por{" "}
          <Link href={autorPerfil.papel === "parceiro" ? `/equipe/parceiros/${op.autor_id}` : `/equipe/membros/${op.autor_id}`}>
            {autorPerfil.nome || autorPerfil.email}
          </Link>{" "}
          em {dataBR(op.criada_em)}.
        </p>
      ) : null}

      {admin ? (
        <section className="cartao" style={{ marginTop: 16 }}>
          <h2>Sua decisão</h2>
          <DecisaoAdmin id={id} fase={f} />
        </section>
      ) : null}

      {autor ? (
        <section className="cartao" style={{ marginTop: 16 }}>
          <h2>Gerenciar</h2>
          {f === "em_analise" || f === "pedido_ajuste" ? (
            <p>
              <Link href={`/oportunidades/${id}/editar`} className="botao">
                Ajustar informações
              </Link>
            </p>
          ) : null}
          {f === "preferencia_vs" ? <p>Aprovada. Entra na vitrine para todos em até 3 dias.</p> : null}
          {f !== "encerrada" && f !== "recusada" ? (
            <RenovarEncerrar id={id} publicada={f === "na_vitrine" || f === "expirada" || f === "preferencia_vs"} />
          ) : null}
        </section>
      ) : null}

      {(autor || equipe) && interesses?.length ? (
        <section style={{ marginTop: 24 }}>
          <h2>Interessados ({interesses.length})</h2>
          <ul className={o.interesses}>
            {interesses.map((i) => {
              const p = pessoa.get(i.interessado_id);
              return (
                <li key={i.id} className="cartao">
                  <p className={o.detalhe}>
                    {p?.nome || "Pessoa da NEXIA"} ·{" "}
                    {p?.papel === "parceiro" ? "parceiro" : p?.papel === "admin" ? "VS" : "membro"} · {STATUS_INTERESSE[i.status]}{" "}
                    · {dataBR(i.criado_em)}
                  </p>
                  <p className={o.texto}>{i.mensagem}</p>
                  {autor && i.status === "enviado" ? <ResponderInteresse id={i.id} /> : null}
                  {autor && i.status === "aceito" && p ? (
                    <p>
                      Contato: {p.email}
                      {p.whatsapp ? ` · ${p.whatsapp}` : ""}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {!autor && !equipe ? (
        <section className="cartao" style={{ marginTop: 16 }}>
          {meuInteresse ? (
            <>
              <p>
                <strong>Seu interesse:</strong> {STATUS_INTERESSE[meuInteresse.status]}.
              </p>
              {meuInteresse.status === "aceito" && autorPerfil ? (
                <p>
                  Contato de quem ofereceu: {autorPerfil.nome} · {autorPerfil.email}
                  {autorPerfil.whatsapp ? ` · ${autorPerfil.whatsapp}` : ""}
                </p>
              ) : null}
            </>
          ) : podeInteressar ? (
            <TenhoInteresse id={id} />
          ) : (
            <p className={o.detalhe}>Esta oportunidade não está mais aberta a novos interesses.</p>
          )}
        </section>
      ) : null}
      {admin && podeInteressar ? (
        <section className="cartao" style={{ marginTop: 16 }}>
          <h2>Interesse da VS</h2>
          <TenhoInteresse id={id} />
        </section>
      ) : null}

      <p className={o.aviso} style={{ marginTop: 24 }}>
        {REGRA_PROTECAO}
      </p>
    </>
  );
}
