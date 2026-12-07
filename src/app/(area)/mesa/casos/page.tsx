import type { Metadata } from "next";
import Link from "next/link";
import { dataBrasilia } from "@/lib/assinatura/virada";
import { exigirUsuario } from "@/lib/auth/sessao";
import { EXPOSICAO, STATUS_CASO, type CasoLive } from "@/lib/casos-live/regras";
import { carregarSalas } from "@/lib/encontros";
import { proximaOcorrencia } from "@/lib/lembretes/agenda";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "../../paginas.module.css";
import e from "../../encontros/encontros.module.css";
import { DecidirCaso } from "./decidir";

export const metadata: Metadata = { title: "Casos para a Live" };

const ORDEM: Record<string, number> = { enviado: 0, agendado: 1, depois: 2, apresentado: 3, recusado: 4 };

export default async function PaginaCasosLive() {
  await exigirUsuario(["admin"]);
  const supabase = await criarClienteServidor();
  const [{ data }, salas] = await Promise.all([
    supabase
      .from("casos_live")
      .select("id, membro_id, empreendimento_id, titulo, pedido, duvida, exposicao, status, data_live, resposta, criado_em")
      .order("criado_em", { ascending: true })
      .limit(300),
    carregarSalas(supabase),
  ]);
  const casos = ((data ?? []) as CasoLive[]).sort((a, b) => ORDEM[a.status] - ORDEM[b.status]);
  const live = salas.find((s) => s.tipo === "live");
  const proxima = live
    ? proximaOcorrencia(
        { diaSemana: live.diaSemana, hora: live.hora, aCadaSemanas: live.aCadaSemanas, referencia: live.referencia },
        new Date(),
      )
    : null;
  const proximaLive = proxima ? dataBrasilia(proxima) : "";

  const idsPerfis = [...new Set(casos.map((c) => c.membro_id))];
  const idsEmp = [...new Set(casos.map((c) => c.empreendimento_id).filter(Boolean))] as string[];
  const [{ data: perfis }, { data: emps }] = await Promise.all([
    idsPerfis.length ? supabase.from("perfis").select("id, nome, email").in("id", idsPerfis) : Promise.resolve({ data: [] }),
    idsEmp.length ? supabase.from("empreendimentos").select("id, nome").in("id", idsEmp) : Promise.resolve({ data: [] }),
  ]);
  const nome = new Map((perfis ?? []).map((p: { id: string; nome: string; email: string }) => [p.id, p.nome || p.email]));
  const emp = new Map((emps ?? []).map((x: { id: string; nome: string }) => [x.id, x.nome]));
  const abertos = casos.filter((c) => c.status === "enviado").length;

  return (
    <>
      <h1 className={estilos.titulo}>Casos para a Live</h1>
      <p>
        {abertos ? `${abertos} caso(s) esperando a sua decisão.` : "Nenhum caso esperando decisão."} O membro recebe a decisão por
        e-mail.
      </p>
      {casos.length ? (
        <ul className={e.casos}>
          {casos.map((c) => (
            <li key={c.id} className="cartao">
              <p className={e.detalhe}>
                <span className={e.status}>{STATUS_CASO[c.status]}</span>
                {c.data_live ? ` · Live de ${c.data_live.split("-").reverse().join("/")}` : ""} ·{" "}
                <Link href={`/equipe/membros/${c.membro_id}`}>{nome.get(c.membro_id) ?? "Membro"}</Link>
                {c.empreendimento_id ? (
                  <>
                    {" · "}
                    <Link href={`/empreendimentos/${c.empreendimento_id}`}>
                      {emp.get(c.empreendimento_id) ?? "Empreendimento"}
                    </Link>
                  </>
                ) : null}
              </p>
              <h3>{c.titulo}</h3>
              <p className={e.texto}>{c.pedido}</p>
              <p className={e.texto}>
                <strong>Dúvida:</strong> {c.duvida}
              </p>
              <p className={e.detalhe}>{EXPOSICAO[c.exposicao]}</p>
              <DecidirCaso id={c.id} status={c.status} dataLive={c.data_live} resposta={c.resposta} proximaLive={proximaLive} />
            </li>
          ))}
        </ul>
      ) : (
        <p className={estilos.vazio}>Nenhum caso candidatado ainda.</p>
      )}
    </>
  );
}
