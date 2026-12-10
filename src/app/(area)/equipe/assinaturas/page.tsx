import type { Metadata } from "next";
import Link from "next/link";
import { exigirUsuario } from "@/lib/auth/sessao";
import { formatarData } from "@/lib/dossie/carregar";
import { formatarMoeda } from "@/lib/dossie/validacao";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "../../paginas.module.css";
import estilosEquipe from "../equipe.module.css";
import { acessoPelaAssinatura } from "@/lib/assinatura/acesso";
import { BotaoReprocessar } from "./botao-reprocessar";
import { BotoesAssinatura } from "./botoes-assinatura";

export const metadata: Metadata = { title: "Assinaturas" };

type Perfil = { nome: string; email: string | null } | { nome: string; email: string | null }[] | null;

type Assinatura = {
  id: number;
  membro_id: string;
  ciclo: "lancamento_3m" | "mensal";
  origem: string;
  valor_total: number | null;
  parcelas: number | null;
  iniciada_em: string;
  vence_em: string | null;
  mensal_desde: string | null;
  asaas_assinatura_id: string | null;
  virada_erro: string | null;
  valor_mensal: number | null;
  desconto_amigo_restante: number;
  desconto_erro: string | null;
  ultimo_pagamento_em: string | null;
  status: "ativa" | "atrasada" | "cancelada";
  atrasada_desde: string | null;
  cancelada_em: string | null;
  perfis: Perfil;
};

type Evento = {
  id: number;
  evento_id: string;
  tipo: string;
  valor: number | null;
  resultado: string | null;
  erro: string | null;
  recebido_em: string;
  membro_id: string | null;
};

const PREVIAS = [
  { rotulo: "hoje", data: "agora" },
  { rotulo: "9/12 às 20h", data: "2026-12-09T20:00:00-03:00" },
  { rotulo: "9/12 às 21h (50%)", data: "2026-12-09T21:00:00-03:00" },
  { rotulo: "10/12 (50%, estendido)", data: "2026-12-10T12:00:00-03:00" },
  { rotulo: "11/12 (40%)", data: "2026-12-11T12:00:00-03:00" },
  { rotulo: "13/12 (20%)", data: "2026-12-13T12:00:00-03:00" },
  { rotulo: "a partir de 14/12", data: "2026-12-14T12:00:00-03:00" },
];

const um = (p: Perfil) => (Array.isArray(p) ? p[0] : p);
const dia = (iso: string | null) => formatarData(iso).slice(0, 10);

/** Vence nos próximos 30 dias (hora de mandar o link da mensalidade). */
function venceEmBreve(iso: string | null): boolean {
  return Boolean(iso) && new Date(iso!).getTime() - Date.now() < 30 * 24 * 3600 * 1000;
}

/** "2026-12-10" → "10/12/2026" (data sem hora: não passa por fuso). */
const diaSimples = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "");

/** Situação de quem não está em dia, com o efeito no acesso (cláusulas 3.4 e 4.4 do Termo). */
function situacao(a: Assinatura): string {
  const acesso = acessoPelaAssinatura(a);
  const d = (x: Date) => x.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  switch (acesso.tipo) {
    case "atraso":
      return `Em atraso desde ${diaSimples(a.atrasada_desde)} · acesso suspenso a partir de ${d(acesso.suspendeEm)}`;
    case "suspenso":
      return `Em atraso desde ${diaSimples(a.atrasada_desde)} · acesso suspenso`;
    case "cancelada":
      return `Cancelada em ${dia(a.cancelada_em)} · pode baixar documentos até ${d(acesso.ate)}`;
    case "encerrado":
      return `Cancelada em ${dia(a.cancelada_em)} · acesso encerrado`;
    default:
      return a.status === "atrasada" ? "Em atraso (sem data de vencimento): confira no Asaas" : a.status;
  }
}

export default async function PaginaAssinaturas() {
  await exigirUsuario(["admin", "equipe"]);
  const supabase = await criarClienteServidor();

  const [{ data: assinaturas }, { data: eventos }] = await Promise.all([
    supabase
      .from("assinaturas")
      .select(
        "id, membro_id, ciclo, origem, valor_total, parcelas, iniciada_em, vence_em, mensal_desde, asaas_assinatura_id, virada_erro, valor_mensal, desconto_amigo_restante, desconto_erro, ultimo_pagamento_em, status, atrasada_desde, cancelada_em, perfis!assinaturas_membro_id_fkey(nome, email)",
      )
      .order("iniciada_em", { ascending: false }),
    supabase
      .from("pagamentos_eventos")
      .select("id, evento_id, tipo, valor, resultado, erro, recebido_em, membro_id")
      .order("recebido_em", { ascending: false })
      .limit(50),
  ]);

  const lista = (assinaturas ?? []) as Assinatura[];
  const avisos = (eventos ?? []) as Evento[];
  const comErro = avisos.filter((e) => e.erro);

  return (
    <>
      <h1 className={estilos.titulo}>Assinaturas</h1>

      <p className={estilosEquipe.detalhe} style={{ marginBottom: 24 }}>
        Prévia da página de oferta (/assinar):{" "}
        {PREVIAS.map((p, i) => (
          <span key={p.data}>
            {i ? " · " : ""}
            <a href={`/assinar?previa=${encodeURIComponent(p.data)}`} target="_blank" rel="noreferrer">
              {p.rotulo}
            </a>
          </span>
        ))}
      </p>

      {comErro.length ? (
        <section className={estilosEquipe.mensagemErro} style={{ marginBottom: 24 }}>
          <strong>Pagamentos que precisam de atenção ({comErro.length})</strong>
          <ul style={{ margin: "8px 0 0", paddingLeft: 18 }}>
            {comErro.map((e) => (
              <li key={e.id}>
                {dia(e.recebido_em)} · {e.valor ? formatarMoeda(e.valor) : "sem valor"} · {e.erro}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {lista.length ? (
        <ul className={estilosEquipe.lista}>
          {lista.map((a) => {
            const p = um(a.perfis);
            const venceLogo = venceEmBreve(a.vence_em);
            return (
              <li key={a.id} className={estilosEquipe.linha}>
                <Link
                  href={`/equipe/membros/${a.membro_id}`}
                  style={{ display: "flex", flexDirection: "column", gap: 2, textDecoration: "none", color: "inherit" }}
                >
                  <span className={estilosEquipe.nome}>{p?.nome || p?.email}</span>
                  <span className={estilosEquipe.detalhe}>
                    {a.origem}
                    {a.valor_total ? ` · ${formatarMoeda(a.valor_total)}` : ""}
                    {a.parcelas && a.parcelas > 1 ? ` em até ${a.parcelas}x` : ""} · desde {dia(a.iniciada_em)}
                  </span>
                  <span className={venceLogo ? estilosEquipe.situacaoDestaque : estilosEquipe.detalhe}>
                    {a.ciclo === "lancamento_3m"
                      ? a.asaas_assinatura_id && a.mensal_desde
                        ? `Lançamento até ${dia(a.vence_em)}; mensalidade de ${formatarMoeda(a.valor_mensal ?? 497)} criada no Asaas, 1º vencimento ${diaSimples(a.mensal_desde)}`
                        : a.status === "cancelada"
                          ? `Condição de lançamento até ${dia(a.vence_em)}`
                          : `Condição de lançamento até ${dia(a.vence_em)}; depois, R$ 497/mês (a mensalidade é criada no Asaas 10 dias antes)`
                      : "Assinatura mensal"}
                  </span>
                  {a.valor_mensal !== null && Number(a.valor_mensal) < 497 ? (
                    <span className={estilosEquipe.detalhe}>
                      Próxima mensalidade com desconto (indicação ou condição da ficha): {formatarMoeda(Number(a.valor_mensal))}
                      {a.desconto_amigo_restante > 0 ? ` (20% de indicado em mais ${a.desconto_amigo_restante})` : ""}
                    </span>
                  ) : null}
                  {a.desconto_erro ? <span className={estilosEquipe.erroCampo}>{a.desconto_erro}</span> : null}
                  {a.virada_erro && !a.asaas_assinatura_id ? (
                    <span className={estilosEquipe.erroCampo}>
                      Não conseguimos criar a mensalidade no Asaas ({a.virada_erro}). A plataforma tenta de novo a cada hora; se
                      continuar, crie a assinatura no Asaas à mão.
                    </span>
                  ) : null}
                  {a.status !== "ativa" ? <span className={estilosEquipe.erroCampo}>{situacao(a)}</span> : null}
                </Link>
                <BotoesAssinatura id={a.id} status={a.status} />
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={estilos.vazio}>Nenhuma assinatura ainda. Elas aparecem aqui assim que o Asaas confirmar um pagamento.</p>
      )}

      <h2 className={estilosEquipe.subtitulo}>Últimos avisos do Asaas</h2>
      {avisos.length ? (
        <ul className={estilosEquipe.lista}>
          {avisos.map((e) => (
            <li key={e.id} className={estilosEquipe.linha}>
              <span className={estilosEquipe.detalhe}>
                {formatarData(e.recebido_em)} · {e.tipo}
                {e.valor ? ` · ${formatarMoeda(e.valor)}` : ""}
              </span>
              <span className={e.erro ? estilosEquipe.erroCampo : estilosEquipe.detalhe}>
                {e.erro ?? e.resultado ?? "em processamento"}
              </span>
              {e.erro || (e.resultado ?? "").startsWith("ignorado") ? <BotaoReprocessar eventoId={e.evento_id} /> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className={estilos.vazio}>Nenhum aviso recebido ainda.</p>
      )}
    </>
  );
}
