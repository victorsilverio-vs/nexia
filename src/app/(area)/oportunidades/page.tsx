import type { Metadata } from "next";
import Link from "next/link";
import { exigirUsuarioComTermo } from "@/lib/termos/servidor";
import {
  LIMITE_ATIVAS,
  ROTULO_FASE,
  TIPOS,
  ativa,
  descreverDados,
  ehTipo,
  fase,
  temSelo,
  type Oportunidade,
} from "@/lib/oportunidades/regras";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "../paginas.module.css";
import o from "./oportunidades.module.css";

export const metadata: Metadata = { title: "Oportunidades" };

const COLUNAS =
  "id, autor_id, tipo, titulo, resumo, uf, cidade, bairro, dados, status, nota_admin, preferencia_ate, expira_em, criada_em";

function Cartao({ op, mostrarFase }: { op: Oportunidade; mostrarFase?: boolean }) {
  const destaque = descreverDados(op.tipo, op.dados).slice(0, 3);
  return (
    <li className={`cartao ${o.cartao}`}>
      <div className={o.etiquetas}>
        <span className={o.etiqueta}>{TIPOS[op.tipo].rotulo}</span>
        {temSelo(op) ? <span className={o.selo}>Informação completa</span> : null}
        {mostrarFase ? <span className={o.etiqueta}>{ROTULO_FASE[fase(op)]}</span> : null}
      </div>
      <h3>
        <Link href={`/oportunidades/${op.id}`}>{op.titulo}</Link>
      </h3>
      <p className={o.detalhe}>{[op.bairro, `${op.cidade}/${op.uf}`].filter(Boolean).join(", ")}</p>
      {destaque.map((d) => (
        <p key={d.rotulo} className={o.detalhe}>
          {d.rotulo}: <strong>{d.valor}</strong>
        </p>
      ))}
    </li>
  );
}

const ABAS_EQUIPE = {
  analisar: "Para analisar",
  preferencia: "Preferência da VS",
  vitrine: "Na vitrine",
  encerradas: "Encerradas e recusadas",
} as const;
type AbaEquipe = keyof typeof ABAS_EQUIPE;

export default async function PaginaOportunidades({
  searchParams,
}: {
  searchParams: Promise<{ tipo?: string; uf?: string; aba?: string }>;
}) {
  const usuario = await exigirUsuarioComTermo(["admin", "equipe", "membro", "parceiro"]);
  const { tipo, uf, aba: abaPedida } = await searchParams;
  const equipe = usuario.papel === "admin" || usuario.papel === "equipe";
  const supabase = await criarClienteServidor();
  // O RLS devolve: as próprias, as da vitrine e aquelas em que a pessoa se interessou; à equipe/admin, todas.
  const { data } = await supabase.from("oportunidades").select(COLUNAS).order("criada_em", { ascending: false }).limit(500);
  const todas = ((data ?? []) as Oportunidade[]).filter((x) => ehTipo(x.tipo));
  const agora = new Date();
  const minhas = todas.filter((x) => x.autor_id === usuario.id);
  const ativas = minhas.filter((x) => ativa(x, agora)).length;
  let vitrine = todas.filter((x) => fase(x, agora) === "na_vitrine" && x.autor_id !== usuario.id);
  if (tipo && ehTipo(tipo)) vitrine = vitrine.filter((x) => x.tipo === tipo);
  if (uf && /^[A-Z]{2}$/.test(uf)) vitrine = vitrine.filter((x) => x.uf === uf);
  const ufs = [...new Set(todas.filter((x) => fase(x, agora) === "na_vitrine").map((x) => x.uf))].sort();

  const aba: AbaEquipe = abaPedida && abaPedida in ABAS_EQUIPE ? (abaPedida as AbaEquipe) : "analisar";
  const daAba = (a: AbaEquipe) =>
    todas.filter((x) => {
      const f = fase(x, agora);
      if (a === "analisar") return f === "em_analise" || f === "pedido_ajuste";
      if (a === "preferencia") return f === "preferencia_vs";
      if (a === "vitrine") return f === "na_vitrine";
      return f === "encerrada" || f === "recusada" || f === "expirada";
    });

  return (
    <>
      <h1 className={estilos.titulo}>Oportunidades</h1>
      <p>
        Negócios do desenvolvimento imobiliário trazidos por membros e parceiros, analisados pelo Victor antes de entrar aqui.
        Quem oferece não é identificado: clique em <strong>Tenho interesse</strong> e, se ele aceitar, os dois recebem o contato.
      </p>

      {equipe ? (
        <section style={{ marginBottom: 32 }}>
          <nav className={o.abas} aria-label="Situação">
            {(Object.keys(ABAS_EQUIPE) as AbaEquipe[]).map((a) => (
              <Link key={a} href={`/oportunidades?aba=${a}`} aria-current={a === aba ? "page" : undefined}>
                {ABAS_EQUIPE[a]} ({daAba(a).length})
              </Link>
            ))}
          </nav>
          {daAba(aba).length ? (
            <ul className={o.lista}>
              {daAba(aba).map((x) => (
                <Cartao key={x.id} op={x} mostrarFase />
              ))}
            </ul>
          ) : (
            <p className={estilos.vazio}>Nada aqui.</p>
          )}
        </section>
      ) : (
        <>
          <section style={{ marginBottom: 32 }}>
            <div className={o.acoes} style={{ justifyContent: "space-between" }}>
              <h2 style={{ margin: 0 }}>
                Suas oportunidades ({ativas} de {LIMITE_ATIVAS})
              </h2>
              {ativas < LIMITE_ATIVAS ? (
                <Link href="/oportunidades/nova" className="botao botao-primario">
                  Nova oportunidade
                </Link>
              ) : (
                <span className={o.detalhe}>Limite de {LIMITE_ATIVAS} ativas. Encerre uma para abrir outra.</span>
              )}
            </div>
            {minhas.length ? (
              <ul className={o.lista} style={{ marginTop: 12 }}>
                {minhas.map((x) => (
                  <Cartao key={x.id} op={x} mostrarFase />
                ))}
              </ul>
            ) : (
              <p className={o.detalhe} style={{ marginTop: 8 }}>
                Você ainda não publicou nenhuma. Até {LIMITE_ATIVAS} por vez: escolha as melhores.
              </p>
            )}
          </section>

          <section>
            <h2>Vitrine</h2>
            <form className={o.acoes} style={{ marginBottom: 12 }}>
              <select name="tipo" defaultValue={tipo ?? ""}>
                <option value="">Todos os tipos</option>
                {Object.entries(TIPOS).map(([k, t]) => (
                  <option key={k} value={k}>
                    {t.rotulo}
                  </option>
                ))}
              </select>
              <select name="uf" defaultValue={uf ?? ""}>
                <option value="">Todos os estados</option>
                {ufs.map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
              <button type="submit" className="botao">
                Filtrar
              </button>
            </form>
            {vitrine.length ? (
              <ul className={o.lista}>
                {vitrine.map((x) => (
                  <Cartao key={x.id} op={x} />
                ))}
              </ul>
            ) : (
              <p className={estilos.vazio}>Nenhuma oportunidade na vitrine agora.</p>
            )}
          </section>
        </>
      )}
    </>
  );
}
