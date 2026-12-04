"use client";

import { useState, type ReactNode } from "react";
import { doCampo, paraCampo } from "@/lib/viabilidade/formato";
import e from "./viabilidade.module.css";

export type TipoCampo = "money" | "num" | "int" | "pct" | "ano";

/** Troca um valor dentro do estudo copiando só o caminho alterado (o resto continua o mesmo objeto). */
export function definir<T>(obj: T, caminho: string, valor: unknown): T {
  const [chave, ...resto] = caminho.split(".");
  const atual = obj as Record<string, unknown> | unknown[];
  const copia = (Array.isArray(atual) ? [...atual] : { ...atual }) as Record<string, unknown>;
  copia[chave] = resto.length ? definir(copia[chave], resto.join("."), valor) : valor;
  return copia as T;
}

export function ler(obj: unknown, caminho: string): unknown {
  return caminho.split(".").reduce<unknown>((a, k) => (a == null ? a : (a as Record<string, unknown>)[k]), obj);
}

/** Entrada numérica que aceita "1.234,56": mostra formatado, deixa digitar livre e reformata ao sair. */
export function EntradaNumero({
  valor,
  tipo,
  dec,
  aoMudar,
  desabilitado,
  rotulo,
  id,
}: {
  valor: number;
  tipo: TipoCampo;
  dec: number;
  aoMudar: (v: number) => void;
  desabilitado?: boolean;
  rotulo?: string;
  id?: string;
}) {
  const [texto, setTexto] = useState<string | null>(null);
  return (
    <input
      id={id}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      aria-label={rotulo}
      disabled={desabilitado}
      value={texto ?? paraCampo(valor, tipo, dec)}
      onFocus={() => setTexto(paraCampo(valor, tipo, dec))}
      onChange={(ev) => {
        setTexto(ev.target.value);
        aoMudar(doCampo(ev.target.value, tipo));
      }}
      onBlur={() => setTexto(null)}
    />
  );
}

export type PropsCampo = {
  caminho: string;
  rotulo: string;
  tipo: TipoCampo | "sel";
  unidade?: string;
  dec?: number;
  dica?: string;
  opcoes?: [string, string][];
};

export function Campo({
  estudo,
  mudar,
  desabilitado,
  caminho,
  rotulo,
  tipo,
  unidade,
  dec,
  dica,
  opcoes,
}: PropsCampo & { estudo: unknown; mudar: (caminho: string, v: unknown) => void; desabilitado: boolean }) {
  const v = ler(estudo, caminho);
  const id = `f-${caminho}`;
  const u = unidade ?? (tipo === "money" ? "R$" : tipo === "pct" ? "%" : "");
  const casas = dec ?? (tipo === "int" || tipo === "ano" ? 0 : 2);
  return (
    <div className={e.campo}>
      <label htmlFor={id}>{rotulo}</label>
      <div className={e.entrada}>
        {tipo === "sel" ? (
          <select id={id} value={String(v)} disabled={desabilitado} onChange={(ev) => mudar(caminho, ev.target.value)}>
            {opcoes?.map(([valor, r]) => (
              <option key={valor} value={valor}>
                {r}
              </option>
            ))}
          </select>
        ) : (
          <>
            {u && tipo === "money" ? <span className={e.unidade}>{u}</span> : null}
            <EntradaNumero
              id={id}
              valor={Number(v) || 0}
              tipo={tipo}
              dec={casas}
              desabilitado={desabilitado}
              aoMudar={(n) => mudar(caminho, n)}
            />
            {u && tipo !== "money" ? <span className={e.unidade}>{u}</span> : null}
          </>
        )}
      </div>
      {dica ? <div className={e.dica}>{dica}</div> : null}
    </div>
  );
}

export function Saida({ rotulo, valor, dica, ruim }: { rotulo: string; valor: ReactNode; dica?: string; ruim?: boolean }) {
  return (
    <div className={e.campo}>
      <span>{rotulo}</span>
      <div className={ruim ? e.saidaRuim : e.saida}>{valor}</div>
      {dica ? <div className={e.dica}>{dica}</div> : null}
    </div>
  );
}

export function Segmento<T extends string>({
  rotulo,
  valor,
  opcoes,
  aoEscolher,
  desabilitado,
  mostrarRotulo = true,
}: {
  rotulo: string;
  valor: T;
  opcoes: [T, string][];
  aoEscolher: (v: T) => void;
  desabilitado?: boolean;
  mostrarRotulo?: boolean;
}) {
  return (
    <div className={e.campo}>
      {mostrarRotulo ? <span>{rotulo}</span> : null}
      <div className={e.segmento} role="group" aria-label={rotulo}>
        {opcoes.map(([v, r]) => (
          <button key={v} type="button" aria-pressed={valor === v} disabled={desabilitado} onClick={() => aoEscolher(v)}>
            {r}
          </button>
        ))}
      </div>
    </div>
  );
}
