import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { hojeEmBrasilia } from "@/lib/negocios/regras";
import { membrosParaCliente, pessoasParaEquipe } from "@/lib/negocios/servidor";
import { criarClienteServico } from "@/lib/supabase/servico";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { exigirUsuarioComTermo } from "@/lib/termos/servidor";
import estilos from "../../paginas.module.css";
import n from "../negocios.module.css";
import { FormularioNovo, type Pessoa } from "./formulario";

export const metadata: Metadata = { title: "Registrar negócio" };

const TITULOS = {
  indiquei: "Indicar um cliente",
  equipe: "Registrar indicação",
} as const;

export default async function PaginaNovoNegocio({
  searchParams,
}: {
  searchParams: Promise<{ tipo?: string; prestador?: string; cliente?: string }>;
}) {
  const usuario = await exigirUsuarioComTermo();
  const equipe = usuario.papel === "admin" || usuario.papel === "equipe";
  // Registro é sempre de quem indica: o antigo "registrar cliente que recebi" (?tipo=recebi) cai na indicação.
  const { prestador, cliente } = await searchParams;
  const clienteInicial = cliente === "membro" ? "membro" : cliente === "externo" ? "externo" : "";
  const tipo = equipe ? "equipe" : "indiquei";
  if (!equipe && usuario.papel !== "membro" && usuario.papel !== "parceiro") redirect("/negocios");

  const supabase = await criarClienteServidor();
  let prestadores: Pessoa[] = [];
  let indicadores: Pessoa[] = [];
  const sugestoes: string[] = [];
  const membros: Pessoa[] = await membrosParaCliente(criarClienteServico(), usuario.id);

  if (tipo === "indiquei") {
    const { data } = await supabase.rpc("prestadores_para_indicacao");
    prestadores = ((data ?? []) as { id: string; nome: string; tipo: string }[]).map((p) => ({
      id: p.id,
      nome: p.nome,
      tipo: p.tipo === "parceiro" ? "parceiro" : p.tipo === "vs" ? "vs" : "membro",
    }));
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
      <h1 className={estilos.titulo}>
        {clienteInicial === "membro"
          ? "Indicar um membro"
          : clienteInicial === "externo"
            ? "Indicar cliente externo"
            : TITULOS[tipo]}
      </h1>
      <p className={n.intro}>
        {tipo === "indiquei"
          ? "Registre antes do primeiro contato do cliente com quem vai atender. A data de hoje fica gravada como prova da indicação, e quem recebe é avisado por e-mail."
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
          membros={membros}
          clienteInicial={clienteInicial}
          prestadorInicial={prestadores.some((p) => p.id === prestador) ? prestador! : ""}
          hoje={hojeEmBrasilia()}
        />
      )}
    </>
  );
}
