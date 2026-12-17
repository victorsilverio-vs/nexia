import Link from "next/link";
import { mi, moeda, pc } from "@/lib/viabilidade/formato";
import { TIPOS_ESTUDO, resumir, type LinhaEstudo } from "@/lib/viabilidade/estudos";
import { CLASSE_SELO } from "./selos";
import { NovoEstudo } from "./novo-estudo";
import e from "./viabilidade.module.css";

/** Estudos de viabilidade do empreendimento, com o resultado do cenário escolhido recalculado pelo motor. */
export function ListaEstudos({
  empreendimentoId,
  estudos,
  podeCriar = true,
}: {
  empreendimentoId: string;
  estudos: LinhaEstudo[];
  podeCriar?: boolean;
}) {
  return (
    <>
      {estudos.length ? (
        <ul className={e.lista}>
          {estudos.map((est) => {
            const r = resumir(est.tipo, est.dados);
            return (
              <li key={est.id} className={e.itemEstudo}>
                <div>
                  <Link href={`/empreendimentos/${empreendimentoId}/viabilidade/${est.id}`}>
                    <strong>{est.nome}</strong>
                  </Link>
                  <small>
                    {TIPOS_ESTUDO[est.tipo].rotulo}
                    {est.travado ? " · travado" : ""} · atualizado em{" "}
                    {new Date(est.atualizado_em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                  </small>
                </div>
                <div className={e.numeros}>
                  <span>
                    {r.rotuloValor} {mi(r.vgv)}
                  </span>
                  {r.lucro != null ? (
                    <>
                      <span>Lucro {r.lucroUsd ? moeda(r.lucro, true) : mi(r.lucro)}</span>
                      {r.margem != null ? <span>Margem {pc(r.margem, 1)}</span> : null}
                      <span>TIR {pc(r.tirA, 1)} a.a.</span>
                    </>
                  ) : null}
                  <span className={CLASSE_SELO[r.veredito.c]}>{r.bloqueado ? "Com pendências" : r.veredito.h}</span>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p>
          Nenhum estudo ainda. O estudo mostra se o negócio para em pé: VGV, custos, lucro, TIR e 27 cenários de venda, custo e
          preço.
        </p>
      )}
      {podeCriar ? <NovoEstudo empreendimentoId={empreendimentoId} /> : null}
    </>
  );
}
