"use client";

import { useState } from "react";
import { doCampo, paraCampo } from "@/lib/viabilidade/formato";
import e from "@/components/viabilidade/viabilidade.module.css";
import m from "./mercado.module.css";

// ---------- campos (aceitam vazio: número não informado é nulo, não zero) ----------

type TipoNum = "money" | "num" | "int" | "pct";

export function NumCampo({
  rotulo,
  valor,
  aoMudar,
  tipo = "num",
  unidade,
  dec,
  dica,
  desab,
}: {
  rotulo: string;
  valor: number | null;
  aoMudar: (v: number | null) => void;
  tipo?: TipoNum;
  unidade?: string;
  dec?: number;
  dica?: string;
  desab: boolean;
}) {
  const [texto, setTexto] = useState<string | null>(null);
  const casas = dec ?? (tipo === "int" ? 0 : 2);
  const u = unidade ?? (tipo === "money" ? "R$" : tipo === "pct" ? "%" : "");
  return (
    <label className={e.campo}>
      <span>{rotulo}</span>
      <span className={e.entrada}>
        {u && tipo === "money" ? <span className={e.unidade}>{u}</span> : null}
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          disabled={desab}
          value={texto ?? paraCampo(valor, tipo, casas)}
          onFocus={() => setTexto(paraCampo(valor, tipo, casas))}
          onChange={(ev) => {
            setTexto(ev.target.value);
            const v = ev.target.value.trim();
            aoMudar(v === "" ? null : Math.max(0, doCampo(v, tipo)));
          }}
          onBlur={() => setTexto(null)}
        />
        {u && tipo !== "money" ? <span className={e.unidade}>{u}</span> : null}
      </span>
      {dica ? <span className={e.dica}>{dica}</span> : null}
    </label>
  );
}

export function TextoCampo({
  rotulo,
  valor,
  aoMudar,
  dica,
  linhas,
  max = 200,
  tipo = "text",
  desab,
  largo,
}: {
  rotulo: string;
  valor: string;
  aoMudar: (v: string) => void;
  dica?: string;
  linhas?: number;
  max?: number;
  tipo?: "text" | "date" | "month";
  desab: boolean;
  largo?: boolean;
}) {
  return (
    <label className={`${e.campo} ${largo || linhas ? m.largo : ""}`}>
      <span>{rotulo}</span>
      {linhas ? (
        <textarea
          className={m.texto}
          rows={linhas}
          maxLength={max}
          disabled={desab}
          value={valor}
          onChange={(ev) => aoMudar(ev.target.value)}
        />
      ) : (
        <span className={e.entrada}>
          <input type={tipo} maxLength={max} disabled={desab} value={valor} onChange={(ev) => aoMudar(ev.target.value)} />
        </span>
      )}
      {dica ? <span className={e.dica}>{dica}</span> : null}
    </label>
  );
}

export function SelCampo({
  rotulo,
  valor,
  opcoes,
  aoMudar,
  desab,
}: {
  rotulo: string;
  valor: string;
  opcoes: [string, string][];
  aoMudar: (v: string) => void;
  desab: boolean;
}) {
  return (
    <label className={e.campo}>
      <span>{rotulo}</span>
      <span className={e.entrada}>
        <select value={valor} disabled={desab} onChange={(ev) => aoMudar(ev.target.value)}>
          {opcoes.map(([v, r]) => (
            <option key={v} value={v}>
              {r}
            </option>
          ))}
        </select>
      </span>
    </label>
  );
}
