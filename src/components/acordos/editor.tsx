"use client";

import { useState, useTransition } from "react";
import type { LinhaAcordo } from "@/lib/acordos/acordo";
import { MODELOS_ACORDO } from "@/lib/acordos/modelos";
import { salvarRascunho, type EstadoAcordo } from "@/app/(area)/equipe/acordos/acoes";
import estilos from "./acordos.module.css";

type LinhaForm = { chave: number; servico: string; percentual: string; base: string; observacao: string };

const nova = (chave: number): LinhaForm => ({ chave, servico: "", percentual: "", base: "", observacao: "" });

/** Editor do rascunho: linhas (serviço, %, base, observação) e condições adicionais. */
export function EditorAcordo({
  perfilId,
  acordoId,
  linhas,
  condicoes,
  aoFechar,
  comModelos = false,
}: {
  perfilId: string;
  acordoId: string | null;
  linhas: LinhaAcordo[];
  condicoes: string;
  aoFechar?: () => void;
  comModelos?: boolean;
}) {
  const [itens, setItens] = useState<LinhaForm[]>(() =>
    linhas.length
      ? linhas.map((l, i) => ({
          chave: i,
          servico: l.servico,
          percentual: String(l.percentual).replace(".", ","),
          base: l.base,
          observacao: l.observacao,
        }))
      : [nova(0)],
  );
  const [textoCondicoes, setTextoCondicoes] = useState(condicoes);
  const [estado, setEstado] = useState<EstadoAcordo>(null);
  const [pendente, iniciar] = useTransition();
  const erros = estado && !estado.ok ? (estado.erros ?? {}) : {};

  const mudar = (chave: number, campo: keyof Omit<LinhaForm, "chave">, valor: string) =>
    setItens((l) => l.map((i) => (i.chave === chave ? { ...i, [campo]: valor } : i)));

  const usarModelo = (id: string) => {
    const m = MODELOS_ACORDO.find((x) => x.id === id);
    if (!m) return;
    const preenchido = itens.some((l) => l.servico || l.percentual || l.base) || textoCondicoes.trim();
    if (preenchido && !window.confirm("Trocar as linhas e condições atuais pelo modelo?")) return;
    setItens(
      m.linhas.map((l, i) => ({
        chave: i,
        servico: l.servico,
        percentual: String(l.percentual).replace(".", ","),
        base: l.base,
        observacao: l.observacao,
      })),
    );
    setTextoCondicoes(m.condicoes);
  };

  const enviar = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    iniciar(async () => {
      const r = await salvarRascunho(perfilId, acordoId, fd);
      setEstado(r);
      if (r?.ok) aoFechar?.();
    });
  };

  return (
    <form onSubmit={enviar} className={estilos.editor}>
      {comModelos ? (
        <label>
          Começar de um modelo
          <select value="" onChange={(e) => usarModelo(e.target.value)}>
            <option value="">Escolha para preencher as linhas</option>
            {MODELOS_ACORDO.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <p className={estilos.ajuda}>
        Exemplos: “Crédito para incorporação · 1,5% · valor do crédito liberado”; “Repasse ao NEXIA · 50% · comissão recebida pelo
        parceiro”; “Venda de unidades · 2% · VGV vendido”.
      </p>
      {itens.map((l, i) => (
        <fieldset key={l.chave} className={estilos.linha}>
          <legend>Linha {i + 1}</legend>
          <label>
            Serviço ou negócio
            <input
              type="text"
              name="servico"
              value={l.servico}
              onChange={(e) => mudar(l.chave, "servico", e.target.value)}
              maxLength={200}
            />
            {erros[`servico_${i}`] ? <span className={estilos.erroCampo}>{erros[`servico_${i}`]}</span> : null}
          </label>
          <label className={estilos.pct}>
            Percentual
            <input
              type="text"
              inputMode="decimal"
              name="percentual"
              value={l.percentual}
              onChange={(e) => mudar(l.chave, "percentual", e.target.value)}
              placeholder="1,5"
              maxLength={7}
            />
            {erros[`percentual_${i}`] ? <span className={estilos.erroCampo}>{erros[`percentual_${i}`]}</span> : null}
          </label>
          <label>
            Sobre o quê (base)
            <input
              type="text"
              name="base"
              value={l.base}
              onChange={(e) => mudar(l.chave, "base", e.target.value)}
              maxLength={200}
            />
            {erros[`base_${i}`] ? <span className={estilos.erroCampo}>{erros[`base_${i}`]}</span> : null}
          </label>
          <label>
            Observação (opcional)
            <input
              type="text"
              name="observacao"
              value={l.observacao}
              onChange={(e) => mudar(l.chave, "observacao", e.target.value)}
              maxLength={500}
            />
          </label>
          {itens.length > 1 ? (
            <button type="button" className={estilos.link} onClick={() => setItens((x) => x.filter((y) => y.chave !== l.chave))}>
              Tirar esta linha
            </button>
          ) : null}
        </fieldset>
      ))}
      <button
        type="button"
        className="botao"
        onClick={() => setItens((x) => [...x, nova(Math.max(...x.map((y) => y.chave)) + 1)])}
        disabled={itens.length >= 30}
      >
        + Linha
      </button>
      <label>
        Condições adicionais (opcional)
        <textarea
          name="condicoes"
          value={textoCondicoes}
          onChange={(e) => setTextoCondicoes(e.target.value)}
          rows={3}
          maxLength={4000}
          placeholder="Ex.: divisão com quem indicou, prazo de repasse, permuta da contribuição..."
        />
      </label>
      {estado ? (
        <p className={estado.ok ? estilos.ok : estilos.erro} role="status">
          {estado.ok ? estado.mensagem : estado.erro}
        </p>
      ) : null}
      <div className={estilos.botoes}>
        <button type="submit" className="botao botao-primario" disabled={pendente}>
          {pendente ? "Salvando…" : "Salvar rascunho"}
        </button>
        {aoFechar ? (
          <button type="button" className="botao" onClick={aoFechar} disabled={pendente}>
            Fechar
          </button>
        ) : null}
      </div>
    </form>
  );
}
