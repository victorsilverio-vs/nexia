import type { Metadata } from "next";
import { exigirUsuarioComTermo } from "@/lib/termos/servidor";
import { carregarSalas, proximaDaSala } from "@/lib/encontros";
import { EXPOSICAO, STATUS_CASO, fraseDecisao, type CasoLive } from "@/lib/casos-live/regras";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "../paginas.module.css";
import e from "./encontros.module.css";
import { BotaoDesistir, CandidatarCaso } from "./formulario";

export const metadata: Metadata = { title: "Encontros" };

export default async function PaginaEncontros() {
  const usuario = await exigirUsuarioComTermo(["membro"]);
  const supabase = await criarClienteServidor();
  const [salas, { data: emps }, { data: casos }] = await Promise.all([
    carregarSalas(supabase),
    supabase.from("empreendimentos").select("id, nome").order("criado_em"),
    supabase
      .from("casos_live")
      .select("id, membro_id, empreendimento_id, titulo, pedido, duvida, exposicao, status, data_live, resposta, criado_em")
      .eq("membro_id", usuario.id)
      .order("criado_em", { ascending: false }),
  ]);
  const meus = (casos ?? []) as CasoLive[];
  const emAnalise = meus.some((c) => c.status === "enviado");

  return (
    <>
      <h1 className={estilos.titulo}>Encontros</h1>
      <section className="cartao">
        <ul className={estilos.encontros}>
          {salas
            .filter((s) => s.tipo !== "conselho")
            .map((s) => (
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

      <section className="cartao" style={{ marginTop: 24 }}>
        <h2>Candidatar um caso para a Live</h2>
        <p>
          Na Live de quarta, às 18h, o Victor analisa casos reais dos membros. Conte o seu caso e a dúvida principal. Ele escolhe
          os casos de cada semana e você recebe a resposta por e-mail.
        </p>
        {emAnalise ? (
          <p className={e.detalhe}>Você já tem um caso em análise. Quando ele for decidido, pode candidatar outro.</p>
        ) : (
          <CandidatarCaso empreendimentos={emps ?? []} />
        )}
      </section>

      {meus.length ? (
        <section style={{ marginTop: 24 }}>
          <h2>Seus casos</h2>
          <ul className={e.casos}>
            {meus.map((c) => (
              <li key={c.id} className="cartao">
                <h3>{c.titulo}</h3>
                <p className={e.status}>
                  {STATUS_CASO[c.status]}
                  {c.status !== "enviado" ? ` · ${fraseDecisao(c.status, c.data_live)}` : ""}
                </p>
                {c.resposta ? <p className={e.texto}>{c.resposta}</p> : null}
                <p className={e.detalhe}>
                  Enviado em {new Date(c.criado_em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })} ·{" "}
                  {EXPOSICAO[c.exposicao]}
                </p>
                {c.status === "enviado" ? <BotaoDesistir id={c.id} /> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
