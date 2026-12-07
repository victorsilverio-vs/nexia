import type { Metadata } from "next";
import Link from "next/link";
import { exigirUsuarioComTermo } from "@/lib/termos/servidor";
import estilos from "../../paginas.module.css";
import { FormularioOportunidade } from "../formulario";

export const metadata: Metadata = { title: "Nova oportunidade" };

export default async function PaginaNovaOportunidade() {
  await exigirUsuarioComTermo(["membro", "parceiro"]);
  return (
    <>
      <Link href="/oportunidades">← Oportunidades</Link>
      <h1 className={estilos.titulo}>Nova oportunidade</h1>
      <p>
        Só negócios do desenvolvimento imobiliário, em um dos quatro tipos abaixo. Quanto mais completa a informação, mais rápido
        o Victor aprova e mais gente séria se interessa.
      </p>
      <FormularioOportunidade id={null} />
    </>
  );
}
