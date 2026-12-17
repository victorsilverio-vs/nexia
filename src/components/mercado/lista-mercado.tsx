"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { criarEstudoMercado } from "@/app/(area)/empreendimentos/[id]/mercado/acoes";
import { CLASSE_SELO } from "@/components/viabilidade/selos";
import e from "@/components/viabilidade/viabilidade.module.css";

export type ItemMercado = {
  id: string;
  nome: string;
  status: "em_elaboracao" | "enviado" | "devolvido" | "aprovado";
  atualizado_em: string;
  concorrentes: number;
};

const SITUACAO = {
  em_elaboracao: { r: "Em elaboração", c: "warn" },
  enviado: { r: "Aguardando o Victor", c: "warn" },
  devolvido: { r: "Devolvido para ajustes", c: "bad" },
  aprovado: { r: "Aprovado", c: "good" },
} as const;

export function ListaMercado({
  empreendimentoId,
  estudos,
  podeCriar = true,
}: {
  empreendimentoId: string;
  estudos: ItemMercado[];
  podeCriar?: boolean;
}) {
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  return (
    <>
      {estudos.length ? (
        <ul className={e.lista}>
          {estudos.map((x) => (
            <li key={x.id} className={e.itemEstudo}>
              <div>
                <Link href={`/empreendimentos/${empreendimentoId}/mercado/${x.id}`}>
                  <strong>{x.nome}</strong>
                </Link>
                <small>
                  {x.concorrentes} concorrente(s) · atualizado em{" "}
                  {new Date(x.atualizado_em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                </small>
              </div>
              <div className={e.numeros}>
                <span className={CLASSE_SELO[SITUACAO[x.status].c]}>{SITUACAO[x.status].r}</span>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p>
          Nenhum estudo ainda. O estudo de mercado mostra quem compra na região, o que os concorrentes vendem, a que preço e como,
          e que produto faz sentido lançar.
        </p>
      )}
      {podeCriar ? (
        <div className={e.novo}>
          <button
            type="button"
            className="botao botao-primario"
            disabled={ocupado}
            onClick={() =>
              iniciar(async () => {
                setErro(null);
                const r = await criarEstudoMercado(empreendimentoId);
                if (r.ok) router.push(`/empreendimentos/${empreendimentoId}/mercado/${r.id}`);
                else setErro(r.erro);
              })
            }
          >
            {ocupado ? "Criando…" : "Novo estudo de mercado"}
          </button>
        </div>
      ) : null}
      {erro ? (
        <p className={e.salvoErro} role="alert">
          {erro}
        </p>
      ) : null}
    </>
  );
}
