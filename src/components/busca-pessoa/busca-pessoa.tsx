"use client";

import { useId, useRef, useState } from "react";
import { filtrarPessoas, type OpcaoPessoa } from "@/lib/negocios/busca";
import b from "./busca-pessoa.module.css";

type Props = {
  /** Nome do campo enviado no formulário. */
  name: string;
  opcoes: OpcaoPessoa[];
  /**
   * "texto": envia o que foi digitado (a lista só ajuda a escrever o nome certo).
   * "id": envia o id de quem foi escolhido na lista; digitar sem escolher não vale.
   */
  modo: "texto" | "id";
  required?: boolean;
  placeholder?: string;
  idInicial?: string;
  maxLength?: number;
};

/** Campo de texto com lista de nomes: vai filtrando enquanto a pessoa digita ("luc" → Lucas, Luciano, Lucileide). */
export function BuscaPessoa({ name, opcoes, modo, required, placeholder, idInicial = "", maxLength = 200 }: Props) {
  const inicial = opcoes.find((o) => o.id === idInicial);
  const [texto, setTexto] = useState(inicial?.nome ?? "");
  const [escolhido, setEscolhido] = useState(inicial?.id ?? "");
  const [aberta, setAberta] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const entrada = useRef<HTMLInputElement>(null);
  const lista = useId();
  const resultados = filtrarPessoas(opcoes, texto);

  const validar = (id: string, t: string) => {
    if (modo !== "id" || !entrada.current) return;
    entrada.current.setCustomValidity(!id && (required || t.trim()) ? "Escolha um nome da lista." : "");
  };

  const escolher = (o: OpcaoPessoa) => {
    setTexto(o.nome);
    setEscolhido(o.id);
    setAberta(false);
    validar(o.id, o.nome);
  };

  return (
    <div className={b.caixa}>
      <input
        ref={entrada}
        type="text"
        role="combobox"
        aria-expanded={aberta && resultados.length > 0}
        aria-controls={lista}
        aria-autocomplete="list"
        autoComplete="off"
        name={modo === "texto" ? name : undefined}
        value={texto}
        required={required}
        maxLength={maxLength}
        placeholder={placeholder ?? "Comece a digitar o nome"}
        onChange={(e) => {
          setTexto(e.target.value);
          setEscolhido("");
          setAtivo(0);
          setAberta(true);
          validar("", e.target.value);
        }}
        onFocus={() => {
          setAberta(true);
          validar(escolhido, texto);
        }}
        onBlur={() => setTimeout(() => setAberta(false), 150)}
        onKeyDown={(e) => {
          if (!aberta || !resultados.length) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setAtivo((a) => (a + 1) % resultados.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setAtivo((a) => (a - 1 + resultados.length) % resultados.length);
          } else if (e.key === "Enter") {
            e.preventDefault();
            escolher(resultados[ativo] ?? resultados[0]);
          } else if (e.key === "Escape") {
            setAberta(false);
          }
        }}
      />
      {modo === "id" ? <input type="hidden" name={name} value={escolhido} /> : null}
      {aberta && resultados.length ? (
        <ul id={lista} role="listbox" className={b.lista}>
          {resultados.map((o, i) => (
            <li
              key={o.id}
              role="option"
              aria-selected={i === ativo}
              className={i === ativo ? b.ativo : undefined}
              onMouseDown={(e) => {
                e.preventDefault();
                escolher(o);
              }}
              onMouseEnter={() => setAtivo(i)}
            >
              {o.nome}
              {o.detalhe ? <small className={b.detalhe}>{o.detalhe}</small> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
