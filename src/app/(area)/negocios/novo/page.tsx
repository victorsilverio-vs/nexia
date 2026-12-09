import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { hojeEmBrasilia } from "@/lib/negocios/regras";
import { pessoasParaEquipe, servicosDaMinhaMatriz } from "@/lib/negocios/servidor";
import { criarClienteServico } from "@/lib/supabase/servico";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { exigirUsuarioComTermo } from "@/lib/termos/servidor";
import estilos from "../../paginas.module.css";
import n from "../negocios.module.css";
import { FormularioNovo, type Pessoa } from "./formulario";

export const metadata: Metadata = { title: "Registrar negócio" };

const TITULOS = {
  indiquei: "Indicar um cliente",
  recebi: "Registrar cliente que recebi pela NEXIA",
  equipe: "Registrar indicação",
} as const;

export default async function PaginaNovoNegocio({
  searchParams,
}: {
  searchParams: Promise<{ tipo?: string; prestador?: string }>;
}) {
  const usuario = await exigirUsuarioComTermo();
  const equipe = usuario.papel === "admin" || usuario.papel === "equipe";
  const { tipo: t, prestador } = await searchParams;
  const tipo = equipe ? "equipe" : t === "recebi" ? "recebi" : "indiquei";
  if (!equipe && usuario.papel !== "membro" && usuario.papel !== "parceiro") redirect("/negocios");

  const supabase = await criarClienteServidor();
  let prestadores: Pessoa[] = [];
  let indicadores: Pessoa[] = [];
  let sugestoes: string[] = [];
  let nomes: Pessoa[] = [];

  if (tipo === "indiquei") {
    const { data } = await supabase.rpc("prestadores_para_indicacao");
    prestadores = ((data ?? []) as { id: string; nome: string; tipo: string }[]).map((p) => ({
      id: p.id,
      nome: p.nome,
      tipo: p.tipo === "parceiro" ? "parceiro" : p.tipo === "vs" ? "vs" : "membro",
    }));
  } else if (tipo === "recebi") {
    // Só nomes (sem contato), para ajudar a escrever quem indicou. A equipe confere depois.
    const [s, todos] = await Promise.all([servicosDaMinhaMatriz(supabase, usuario.id), pessoasParaEquipe(criarClienteServico())]);
    sugestoes = s;
    nomes = [
      { id: "equipe", nome: "Equipe NEXIA" },
      { id: "live", nome: "Live NEXIA" },
      { id: "board", nome: "Board NEXIA" },
      ...todos.filter((p) => p.id !== usuario.id),
    ];
  } else {
    const todos = await pessoasParaEquipe(supabase);
    prestadores = todos;
    indicadores = todos;
  }

  return (
    <>
      <p>
        <Link href="/negocios">← Negócios</Link>
      </p>
      <h1 className={estilos.titulo}>{TITULOS[tipo]}</h1>
      <p className={n.intro}>
        {tipo === "indiquei"
          ? "Registre antes do primeiro contato do cliente com o prestador. A data de hoje fica gravada como prova da indicação, e o prestador recebe um aviso por e-mail."
          : tipo === "recebi"
            ? "Chegou a você um cliente por meio da NEXIA (live, board, grupo, outro membro ou parceiro)? Registre em até 5 dias úteis do primeiro contato."
            : "Indicações feitas pela VS ou combinadas fora da plataforma. A data pode ser anterior a hoje."}
      </p>
      {tipo === "indiquei" && !prestadores.length ? (
        <p className={estilos.vazio}>Ainda não há prestadores disponíveis para indicação.</p>
      ) : (
        <FormularioNovo
          tipo={tipo}
          prestadores={prestadores}
          indicadores={indicadores}
          sugestoes={sugestoes}
          nomes={nomes}
          prestadorInicial={prestadores.some((p) => p.id === prestador) ? prestador! : ""}
          hoje={hojeEmBrasilia()}
        />
      )}
    </>
  );
}
