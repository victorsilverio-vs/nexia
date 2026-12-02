import type { Metadata } from "next";
import Link from "next/link";
import { marked } from "marked";
import { exigirUsuario } from "@/lib/auth/sessao";
import { contextoTermo } from "@/lib/termos/servidor";
import { TERMO_ADESAO, preencherTermo, termoComRegistro, validarDadosParte } from "@/lib/termos/termo";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "./termo.module.css";
import { FluxoTermo } from "./fluxo";

export const metadata: Metadata = { title: "Termo de Adesão" };

export default async function PaginaTermo() {
  const usuario = await exigirUsuario();
  const supabase = await criarClienteServidor();

  if (usuario.papel !== "membro") {
    return (
      <div className={estilos.caixa}>
        <h1>{TERMO_ADESAO.titulo}</h1>
        <p>O Termo de Adesão é aceito pelos membros na primeira entrada. Na ficha de cada membro você vê o termo aceito.</p>
      </div>
    );
  }

  const { data: aceite } = await supabase
    .from("aceites_termo")
    .select("conteudo, aceito_em, email_confirmado, ip, hash_conteudo, versao")
    .eq("perfil_id", usuario.id)
    .eq("termo", TERMO_ADESAO.termo)
    .eq("versao", TERMO_ADESAO.versao)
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
        <Link href="/dossie" className="botao botao-primario">
          Ir para o dossiê
        </Link>
        <article className={estilos.texto} dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    );
  }

  const contexto = await contextoTermo(supabase, usuario.id, usuario.email);
  const dadosOk = Object.keys(validarDadosParte(contexto.dados)).length === 0;
  const previa = dadosOk
    ? await marked.parse(
        preencherTermo(TERMO_ADESAO.modelo, {
          dados: contexto.dados,
          condicaoPromocional: contexto.condicaoPromocional,
          escolhas: { conexoes: false, mapa: "nao", gravacao: false },
          aceitaArbitragem: contexto.dados.tipoPessoa === "pj" ? false : null,
        }),
      )
    : "";

  return (
    <FluxoTermo
      titulo={TERMO_ADESAO.titulo}
      dados={contexto.dados}
      dadosOk={dadosOk}
      previaHtml={previa}
      email={usuario.email}
    />
  );
}
