"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { definirCupula } from "@/app/(area)/mesa/encontros/acoes";

/** Admin inclui ou retira o membro da Cúpula (passa a ver o Conselho da Cúpula). */
export function MarcarCupula({ membroId, naCupula }: { membroId: string; naCupula: boolean }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  return (
    <div>
      <label style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 600 }}>
        <input
          type="checkbox"
          checked={naCupula}
          disabled={pendente}
          onChange={(e) => {
            const marcar = e.target.checked;
            setErro(null);
            iniciar(async () => {
              const r = await definirCupula(membroId, marcar);
              if (!r.ok) setErro(r.erro ?? "Erro.");
              router.refresh();
            });
          }}
        />
        Membro da Cúpula (vê o Conselho da Cúpula)
      </label>
      {erro ? <p style={{ color: "var(--erro)", margin: "6px 0 0" }}>{erro}</p> : null}
    </div>
  );
}
