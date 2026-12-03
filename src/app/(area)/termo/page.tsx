import type { Metadata } from "next";
import Link from "next/link";
import { marked } from "marked";
import { exigirUsuario } from "@/lib/auth/sessao";
import { contextoTermo } from "@/lib/termos/servidor";
import { TERMO_ADESAO, preencherTermo, termoComRegistro, termoDoPapel, validarDadosParte } from "@/lib/termos/termo";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "./termo.module.css";
import { FluxoTermo } from "./fluxo";

export const metadata: Metadata = { title: "Termo" };

export default async function PaginaTermo() {
  const usuario = await exigirUsuario();
  const supabase = await criarClienteServidor();

  const def = termoDoPapel(usuario.papel);
  if (!def) {
    return (
      <div className={estilos.caixa}>
        <h1>{TERMO_ADESAO.titulo}</h1>
        <p>
          O Termo de Adesão é aceito pelos membros, e o Termo de Parceria pelos parceiros, na primeira entrada. Na ficha de cada
          pessoa você vê o termo aceito.
        </p>
      </div>
    );
  }
  const parceria = def.termo === "parceria_hub";

  const { data: aceite } = await supabase
    .from("aceites_termo")
    .select("conteudo, aceito_em, email_confirmado, ip, hash_conteudo, versao")
    .eq("perfil_id", usuario.id)
    .eq("termo", def.termo)
    .eq("versao", def.versao)
    .order("aceito_em", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (aceite) {
    const completo = termoComRegistro(aceite.conteudo, {
      aceitoEm: new Date(aceite.aceito_em),
      emailConfirmado: aceite.email_confirmado,
      ip: aceite.ip,
      hash: aceite.hash_conteudo,
      versao: aceite.versao,
    });
    const html = await marked.parse(completo);
    return (
      <div className={estilos.caixa}>
        <p className={estilos.ok}>Termo aceito. Uma cópia foi enviada para o seu e-mail.</p>
        <Link href={parceria ? "/perfil" : "/dossie"} className="botao botao-primario">
          {parceria ? "Ir para o meu perfil" : "Ir para o dossiê"}
        </Link>
        <article className={estilos.texto} dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    );
  }

  const contexto = await contextoTermo(supabase, usuario.id, usuario.email);
  const faltaCargo = parceria && contexto.dados.tipoPessoa === "pj" && !(contexto.dados.representanteCargo ?? "").trim();
  const dadosOk = Object.keys(validarDadosParte(contexto.dados)).length === 0 && !faltaCargo;
  const previa = dadosOk
    ? await marked.parse(
        preencherTermo(def.modelo, {
          dados: contexto.dados,
          condicaoPromocional: contexto.condicaoPromocional,
          escolhas: { conexoes: false, mapa: "nao", gravacao: false },
          aceitaArbitragem: parceria || contexto.dados.tipoPessoa === "pj" ? false : null,
          termo: def.termo,
        }),
      )
    : "";

  return (
    <FluxoTermo
      titulo={def.titulo}
      parceria={parceria}
      dados={contexto.dados}
      dadosOk={dadosOk}
      previaHtml={previa}
      email={usuario.email}
    />
  );
}
