"use client";

import Link from "next/link";
import { useActionState, useTransition, useState } from "react";
import { useRouter } from "next/navigation";
import { concluirAnalise, retirarDaPauta, salvarNaPauta } from "./acoes";

type Pauta = { id: string; resumo: string; dataConselho: string | null; acessos: number } | null;
type Analisado = { id: string; analisadoEm: string; parecer: string | null };

/** No empreendimento, só para o admin: levar ao Conselho da Cúpula, ajustar, concluir ou retirar. */
export function CartaoConselho({
  empreendimentoId,
  pauta,
  analisados,
}: {
  empreendimentoId: string;
  pauta: Pauta;
  analisados: Analisado[];
}) {
  const router = useRouter();
  const [salvo, salvar, salvando] = useActionState(salvarNaPauta.bind(null, empreendimentoId), null);
  const [concluido, concluir, concluindo] = useActionState(
    pauta ? concluirAnalise.bind(null, empreendimentoId, pauta.id) : async () => null,
    null,
  );
  const [retirando, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);

  const msg = (r: { ok: boolean; mensagem?: string; erro?: string } | null) =>
    r ? <p style={{ margin: 0, color: r.ok ? "var(--sucesso)" : "var(--erro)" }}>{r.ok ? r.mensagem : r.erro}</p> : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <p style={{ margin: 0 }}>
        {pauta
          ? `Na pauta do Conselho. A Cúpula vê o resumo abaixo e os dados básicos (local, área, tipologia, terreno e etapa), só leitura. ${pauta.acessos} pessoa(s) da Cúpula já abriram.`
          : "Leve este empreendimento à pauta do Conselho da Cúpula. A Cúpula verá, só leitura, o resumo que você escrever e os dados básicos (local, área, tipologia, terreno e etapa). Dossiê, documentos e contatos ficam de fora."}{" "}
        <Link href="/conselho">Ver a pauta</Link>
      </p>
      <form key={pauta?.id ?? "nova"} action={salvar} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {pauta ? <input type="hidden" name="pauta_id" value={pauta.id} /> : null}
        <label style={{ display: "flex", flexDirection: "column", gap: 4, fontWeight: 600 }}>
          Resumo para a Cúpula
          <textarea
            name="resumo"
            rows={5}
            maxLength={6000}
            defaultValue={pauta?.resumo ?? ""}
            placeholder="O negócio, os números principais e o que você quer que o Conselho analise."
          />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 4, fontWeight: 600, maxWidth: 240 }}>
          Data do Conselho (opcional)
          <input type="date" name="data_conselho" defaultValue={pauta?.dataConselho ?? ""} />
        </label>
        <div>
          <button type="submit" className="botao botao-primario" disabled={salvando}>
            {pauta ? "Salvar alterações" : "Levar ao Conselho"}
          </button>
        </div>
      </form>
      {msg(salvo)}

      {pauta ? (
        <form
          action={concluir}
          style={{ display: "flex", flexDirection: "column", gap: 8, borderTop: "1px solid var(--cinza-200)", paddingTop: 12 }}
        >
          <label style={{ display: "flex", flexDirection: "column", gap: 4, fontWeight: 600 }}>
            Parecer do Conselho (fica só para você e a equipe)
            <textarea name="parecer" rows={3} maxLength={6000} />
          </label>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
            <button type="submit" className="botao" disabled={concluindo}>
              Marcar como analisado
            </button>
            <button
              type="button"
              className="botao"
              disabled={retirando}
              onClick={() => {
                if (!window.confirm("Retirar da pauta sem registrar análise?")) return;
                setErro(null);
                iniciar(async () => {
                  const r = await retirarDaPauta(empreendimentoId, pauta.id);
                  if (!r.ok) setErro(r.erro);
                  router.refresh();
                });
              }}
            >
              Retirar da pauta
            </button>
          </div>
        </form>
      ) : null}
      {msg(concluido)}
      {erro ? <p style={{ margin: 0, color: "var(--erro)" }}>{erro}</p> : null}

      {analisados.length ? (
        <div>
          <strong>Já analisado no Conselho</strong>
          <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
            {analisados.map((a) => (
              <li key={a.id}>
                {new Date(a.analisadoEm).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                {a.parecer ? `: ${a.parecer}` : ""}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
