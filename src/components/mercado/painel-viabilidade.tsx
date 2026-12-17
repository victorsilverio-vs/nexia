"use client";

import { useState } from "react";
import { aplicarNoEdificio, prazoDeVendas, type MercadoParaViabilidade } from "@/lib/mercado/integracao";
import type { Estudo } from "@/lib/viabilidade/edificio/premissas";
import { brl, num, pc } from "@/lib/viabilidade/formato";
import e from "@/components/viabilidade/viabilidade.module.css";

/**
 * Leva o estudo de mercado APROVADO para a viabilidade do edifício. Nada muda sem clique:
 * a pessoa escolhe que preço vai em cada tipologia e se usa a forma de pagamento e o prazo de vendas.
 */
export function PainelMercadoEdificio({
  estudos,
  viabilidade,
  aoAplicar,
}: {
  estudos: MercadoParaViabilidade[];
  viabilidade: Estudo;
  aoAplicar: (novo: Estudo) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [idEstudo, setIdEstudo] = useState(estudos[0]?.id ?? "");
  const m = estudos.find((x) => x.id === idEstudo) ?? estudos[0];
  const sugestao = (nome: string) => {
    // Sugere o produto cujo rótulo tem a mesma tipologia (ex.: "2 quartos").
    const n = nome.toLowerCase();
    return m?.produtos.find((p) => n && n.includes(p.rotulo.split(" · ")[0].toLowerCase()))?.id ?? "";
  };
  const [precos, setPrecos] = useState<string[]>(() => viabilidade.tip.map((t) => sugestao(t.n)));
  const [pagamento, setPagamento] = useState(Boolean(m?.pagamento));
  const [prazo, setPrazo] = useState(Boolean(m?.velocidade));
  const [feito, setFeito] = useState(false);
  if (!m) return null;

  const prazoNovo = prazoDeVendas(viabilidade, m.velocidade);
  const precosAtuais = viabilidade.tip.map((_, i) => precos[i] ?? "");

  return (
    <div className={e.faixa} style={{ flexDirection: "column", alignItems: "stretch" }}>
      <span>
        <b>Estudo de mercado concluído:</b> {m.nome} (concluído em{" "}
        {new Date(m.aprovadoEm).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}).{" "}
        {!aberto ? (
          <button type="button" className={e.botaoTexto} onClick={() => setAberto(true)}>
            Usar preço e forma de pagamento dele
          </button>
        ) : null}
      </span>
      {aberto ? (
        <>
          {estudos.length > 1 ? (
            <label className={e.campo}>
              <span>Qual estudo</span>
              <span className={e.entrada}>
                <select value={m.id} onChange={(ev) => setIdEstudo(ev.target.value)}>
                  {estudos.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.nome}
                    </option>
                  ))}
                </select>
              </span>
            </label>
          ) : null}
          {viabilidade.tip.length ? (
            <div className={e.rolagem}>
              <table className={e.tabela}>
                <thead>
                  <tr>
                    <th>Tipologia da viabilidade</th>
                    <th>Preço/m² hoje</th>
                    <th>Usar o preço do mercado</th>
                  </tr>
                </thead>
                <tbody>
                  {viabilidade.tip.map((t, i) => (
                    <tr key={i}>
                      <td>{t.n || `Tipologia ${i + 1}`}</td>
                      <td>{brl(t.p)}</td>
                      <td>
                        <select
                          aria-label={`Preço para ${t.n || `tipologia ${i + 1}`}`}
                          value={precosAtuais[i]}
                          onChange={(ev) => setPrecos(precosAtuais.map((x, j) => (j === i ? ev.target.value : x)))}
                        >
                          <option value="">Não mexer</option>
                          {m.produtos.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.rotulo}: {brl(p.precoM2)}/m²
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <span>
              A viabilidade ainda não tem tipologias: vamos criar uma por produto recomendado (
              {m.produtos.map((p) => p.rotulo).join(", ")}). Depois preencha quantas unidades de cada.
            </span>
          )}
          <label>
            <input
              type="checkbox"
              checked={pagamento && Boolean(m.pagamento)}
              disabled={!m.pagamento}
              onChange={(ev) => setPagamento(ev.target.checked)}
            />{" "}
            Forma de pagamento
            {m.pagamento
              ? `: ${pc(m.pagamento.entrada, 0)} entrada, ${pc(m.pagamento.parcelas, 0)} mensais, ${pc(m.pagamento.reforcos, 0)} reforços, ${pc(
                  m.pagamento.chaves,
                  0,
                )} chaves, ${pc(m.pagamento.pos, 0)} pós-chaves`
              : " (o estudo de mercado não fecha 100%)"}
          </label>
          <label>
            <input
              type="checkbox"
              checked={prazo && Boolean(prazoNovo)}
              disabled={!prazoNovo}
              onChange={(ev) => setPrazo(ev.target.checked)}
            />{" "}
            Prazo de vendas do cenário base
            {prazoNovo
              ? `: ${num(prazoNovo)} meses (${num(m.velocidade, 1)} unidades por mês)`
              : m.velocidade
                ? " (preencha as unidades das tipologias primeiro)"
                : " (o estudo de mercado não tem velocidade)"}
          </label>
          <span className={e.novo}>
            <button
              type="button"
              className="botao botao-primario"
              onClick={() => {
                aoAplicar(aplicarNoEdificio(viabilidade, m, { precos: precosAtuais, pagamento, prazo }));
                setFeito(true);
                setAberto(false);
              }}
            >
              Aplicar na viabilidade
            </button>
            <button type="button" className="botao" onClick={() => setAberto(false)}>
              Cancelar
            </button>
          </span>
        </>
      ) : feito ? (
        <span>Aplicado. Confira os números nas telas Produto e Vendas.</span>
      ) : null}
    </div>
  );
}
