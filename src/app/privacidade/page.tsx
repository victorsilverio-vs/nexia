import type { Metadata } from "next";
import Link from "next/link";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Fragment, type ReactNode } from "react";
import { Marca } from "@/components/marca";
import estilos from "./privacidade.module.css";

export const metadata: Metadata = { title: "Política de Privacidade" };

// Fonte única do texto: docs/politica-de-privacidade.md (o mesmo arquivo vira o .docx da revisão jurídica).
const TEXTO = readFileSync(join(process.cwd(), "docs", "politica-de-privacidade.md"), "utf8");

/** Negrito **assim** dentro de uma linha. */
function emLinha(texto: string): ReactNode[] {
  return texto.split(/(\*\*[^*]+\*\*)/g).map((parte, i) =>
    parte.startsWith("**") ? <strong key={i}>{parte.slice(2, -2)}</strong> : <Fragment key={i}>{parte}</Fragment>,
  );
}

/** Markdown mínimo: títulos (#, ##), listas (-) e parágrafos. */
function renderizar(md: string): ReactNode[] {
  const blocos = md.trim().split(/\n\s*\n/);
  return blocos.map((bloco, i) => {
    const linhas = bloco.split("\n");
    if (bloco.startsWith("# ")) return <h1 key={i}>{bloco.slice(2)}</h1>;
    if (bloco.startsWith("## ")) return <h2 key={i}>{bloco.slice(3)}</h2>;
    if (linhas.every((l) => l.startsWith("- "))) {
      return (
        <ul key={i}>
          {linhas.map((l, j) => (
            <li key={j}>{emLinha(l.slice(2))}</li>
          ))}
        </ul>
      );
    }
    return <p key={i}>{emLinha(bloco.replace(/\n/g, " "))}</p>;
  });
}

export default function PaginaPrivacidade() {
  return (
    <main className={estilos.pagina}>
      <Link href="/" aria-label="NEXIA">
        <Marca />
      </Link>
      <article className={estilos.texto}>{renderizar(TEXTO)}</article>
    </main>
  );
}
