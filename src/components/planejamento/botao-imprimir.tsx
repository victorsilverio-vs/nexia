"use client";

export function BotaoImprimir({ rotulo = "Baixar PDF" }: { rotulo?: string }) {
  return (
    <button type="button" className="botao" onClick={() => window.print()}>
      {rotulo}
    </button>
  );
}
