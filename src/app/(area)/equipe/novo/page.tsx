import type { Metadata } from "next";
import Link from "next/link";
import { exigirUsuario } from "@/lib/auth/sessao";
import estilos from "../../paginas.module.css";
import estilosEquipe from "../equipe.module.css";
import { FormularioCadastro } from "./formulario";

export const metadata: Metadata = { title: "Cadastrar membro" };

export default async function PaginaNovoMembro({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  await exigirUsuario(["admin", "equipe"]);
  const parceiro = (await searchParams).tipo === "parceiro";
  return (
    <>
      <Link href={parceiro ? "/equipe/parceiros" : "/equipe"} className={estilosEquipe.voltar}>
        ← {parceiro ? "Parceiros" : "Membros"}
      </Link>
      <h1 className={estilos.titulo}>{parceiro ? "Cadastrar parceiro" : "Cadastrar membro"}</h1>
      <FormularioCadastro tipoInicial={parceiro ? "parceiro" : "membro"} />
    </>
  );
}
