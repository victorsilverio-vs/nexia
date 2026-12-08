import type { Metadata } from "next";
import { ETAPAS } from "@/lib/empreendimentos/do-dossie";
import { exigirUsuarioComTermo } from "@/lib/termos/servidor";
import estilos from "../paginas.module.css";
import c from "./conhecimento.module.css";

export const metadata: Metadata = { title: "Conhecimento" };

export default async function PaginaConhecimento() {
  await exigirUsuarioComTermo(["admin", "equipe", "membro"]);

  return (
    <>
      <h1 className={estilos.titulo}>Conhecimento</h1>
      <p>Vídeos de conteúdo sobre cada uma das 7 etapas do desenvolvimento imobiliário.</p>
      <p className={c.aviso}>Em desenvolvimento, disponível em breve.</p>

      <ol className={c.etapas}>
        {ETAPAS.map((nome, i) => (
          <li key={nome} className="cartao">
            <div className={c.etapa}>
              <span className={c.numero}>Etapa {i + 1}</span>
              <h2 className={c.nome}>{nome}</h2>
            </div>
            <span className={c.selo}>Em breve</span>
          </li>
        ))}
      </ol>
    </>
  );
}
