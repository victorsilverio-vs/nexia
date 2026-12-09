"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { marked } from "marked";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { enviarEmail } from "@/lib/email/enviar";
import { emailCodigoAceite, emailCopiaTermo } from "@/lib/email/modelos";
import { contextoTermo, termoAceito } from "@/lib/termos/servidor";
import {
  TENTATIVAS_CODIGO,
  VALIDADE_CODIGO_MIN,
  gerarCodigo,
  hashCodigo,
  hashTexto,
  preencherTermo,
  soDigitos,
  termoComRegistro,
  termoDoPapel,
  validarDadosParte,
  type DadosParte,
  type EscolhaMapa,
  type Escolhas,
  type TipoPessoa,
} from "@/lib/termos/termo";
import { criarClienteServico } from "@/lib/supabase/servico";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export type Resultado =
  | { ok: true }
  | { ok: false; erro: string; erros?: Record<string, string>; valores?: Record<string, string> };

export async function salvarDadosContratuais(_anterior: Resultado | null, formData: FormData): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario) return { ok: false, erro: "Sua sessão expirou. Entre de novo." };

  const def = termoDoPapel(usuario.papel);
  if (!def) return { ok: false, erro: "Seu perfil não aceita termo." };
  const tipoPessoa: TipoPessoa = formData.get("tipo_pessoa") === "pj" ? "pj" : "pf";
  const txt = (c: string) =>
    String(formData.get(c) ?? "")
      .trim()
      .slice(0, 300);
  const dados: DadosParte = {
    tipoPessoa,
    nome: txt("nome"),
    documento: soDigitos(txt("documento")),
    endereco: txt("endereco"),
    email: usuario.email,
    whatsapp: "",
    representanteNome: tipoPessoa === "pj" ? txt("representante_nome") : "",
    representanteCpf: tipoPessoa === "pj" ? soDigitos(txt("representante_cpf")) : "",
    representanteCargo: tipoPessoa === "pj" ? txt("representante_cargo").slice(0, 120) : "",
  };
  const erros = validarDadosParte(dados);
  // O Termo de Parceria qualifica o representante com o cargo.
  if (def.termo === "parceria_hub" && tipoPessoa === "pj" && (dados.representanteCargo ?? "").length < 2) {
    erros.representanteCargo = "Informe o cargo de quem representa a empresa.";
  }
  // Devolve o que foi digitado, para o formulário não apagar tudo em caso de erro.
  const valores = Object.fromEntries(
    ["tipo_pessoa", "nome", "documento", "endereco", "representante_nome", "representante_cpf", "representante_cargo"].map(
      (c) => [c, txt(c)],
    ),
  );
  if (Object.keys(erros).length) return { ok: false, erro: "Confira os campos destacados.", erros, valores };

  const supabase = await criarClienteServidor();
  const campos = {
    tipo_pessoa: dados.tipoPessoa,
    nome: dados.nome,
    documento: dados.documento,
    endereco: dados.endereco,
    representante_nome: dados.representanteNome || null,
    representante_cpf: dados.representanteCpf || null,
    representante_cargo: dados.representanteCargo || null,
  };
  // Atualiza se já existe; senão cria. (Upsert tentaria regravar perfil_id, que ninguém pode alterar.)
  const { data: atualizados, error: erroUpdate } = await supabase
    .from("dados_contratuais")
    .update(campos)
    .eq("perfil_id", usuario.id)
    .select("perfil_id");
  const { error } = atualizados?.length
    ? { error: erroUpdate }
    : await supabase.from("dados_contratuais").insert({ perfil_id: usuario.id, ...campos });
  if (error) return { ok: false, erro: "Não conseguimos salvar agora. Tente de novo.", valores };
  revalidatePath("/termo");
  return { ok: true };
}

export async function enviarCodigo(): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario) return { ok: false, erro: "Sua sessão expirou. Entre de novo." };
  const def = termoDoPapel(usuario.papel);
  if (!def) return { ok: false, erro: "Seu perfil não aceita termo." };
  const FINALIDADE = def.finalidade;

  const servico = criarClienteServico();
  const umMinutoAtras = new Date(Date.now() - 60_000).toISOString();
  const { data: recente } = await servico
    .from("codigos_confirmacao")
    .select("id")
    .eq("perfil_id", usuario.id)
    .eq("finalidade", FINALIDADE)
    .gte("criado_em", umMinutoAtras)
    .limit(1);
  if (recente?.length) return { ok: false, erro: "Acabamos de enviar um código. Espere um minuto para pedir outro." };

  const codigo = gerarCodigo();
  const { error } = await servico.from("codigos_confirmacao").insert({
    perfil_id: usuario.id,
    finalidade: FINALIDADE,
    codigo_hash: hashCodigo(usuario.id, codigo),
    expira_em: new Date(Date.now() + VALIDADE_CODIGO_MIN * 60_000).toISOString(),
  });
  if (error) return { ok: false, erro: "Não conseguimos gerar o código. Tente de novo." };

  const { assunto, html } = emailCodigoAceite(codigo);
  const envio = await enviarEmail(usuario.email, assunto, html);
  if (!envio.enviado) return { ok: false, erro: "Não conseguimos enviar o e-mail com o código. Tente de novo em instantes." };
  return { ok: true };
}

export type DadosAceite = {
  codigo: string;
  conexoes: boolean;
  mapa: EscolhaMapa;
  gravacao: boolean;
  aceitaArbitragem: boolean;
  aceitaTermo: boolean;
};

export async function confirmarAceite(entrada: DadosAceite): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario) return { ok: false, erro: "Sua sessão expirou. Entre de novo." };
  const def = termoDoPapel(usuario.papel);
  if (!def) return { ok: false, erro: "Seu perfil não aceita termo." };
  const parceria = def.termo === "parceria_hub";
  const FINALIDADE = def.finalidade;
  if (entrada?.aceitaTermo !== true)
    return { ok: false, erro: "Para continuar, marque que leu e aceita o Termo e a Política de Privacidade." };
  const mapa: EscolhaMapa = ["com_nome", "anonimo", "nao"].includes(entrada.mapa) ? entrada.mapa : "nao";
  // O Termo de Parceria não tem as autorizações da cláusula 8.3 do Termo de Adesão.
  const escolhas: Escolhas | Record<string, never> = parceria
    ? {}
    : { conexoes: entrada.conexoes === true, mapa, gravacao: entrada.gravacao === true };

  const supabase = await criarClienteServidor();
  if (await termoAceito(supabase, usuario.id, def)) return { ok: true };

  // 1. Confere o código mais recente.
  const servico = criarClienteServico();
  const { data: registro } = await servico
    .from("codigos_confirmacao")
    .select("id, codigo_hash, expira_em, tentativas, usado_em")
    .eq("perfil_id", usuario.id)
    .eq("finalidade", FINALIDADE)
    .order("criado_em", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!registro || registro.usado_em || new Date(registro.expira_em).getTime() < Date.now()) {
    return { ok: false, erro: "Código expirado. Peça um novo." };
  }
  if (registro.tentativas >= TENTATIVAS_CODIGO) return { ok: false, erro: "Muitas tentativas. Peça um novo código." };
  await servico
    .from("codigos_confirmacao")
    .update({ tentativas: registro.tentativas + 1 })
    .eq("id", registro.id);
  if (hashCodigo(usuario.id, entrada.codigo ?? "") !== registro.codigo_hash) return { ok: false, erro: "Código incorreto." };

  // 2. Monta o texto exatamente como aceito.
  const contexto = await contextoTermo(supabase, usuario.id, usuario.email);
  const erros = validarDadosParte(contexto.dados);
  if (Object.keys(erros).length) return { ok: false, erro: "Seus dados contratuais estão incompletos. Volte ao passo 1." };
  if (parceria && contexto.dados.tipoPessoa === "pj" && !(contexto.dados.representanteCargo ?? "").trim()) {
    return { ok: false, erro: "Falta o cargo de quem representa a empresa. Volte ao passo 1." };
  }
  // Arbitragem: no Termo de Adesão só para pessoa jurídica; no de Parceria, para todos.
  const comArbitragem = parceria || contexto.dados.tipoPessoa === "pj";
  const aceiteArbitragem = comArbitragem ? entrada.aceitaArbitragem === true : null;
  const texto = preencherTermo(def.modelo, {
    dados: contexto.dados,
    condicaoPromocional: contexto.condicaoPromocional,
    escolhas: parceria ? { conexoes: false, mapa: "nao", gravacao: false } : (escolhas as Escolhas),
    aceitaArbitragem: aceiteArbitragem,
    termo: def.termo,
  });
  const hash = hashTexto(texto);
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || null;
  const navegador = (h.get("user-agent") ?? "").slice(0, 300) || null;
  const aceitoEm = new Date();

  // 3. Grava a prova (só o servidor pode) e marca o código como usado.
  const { error } = await servico.from("aceites_termo").insert({
    perfil_id: usuario.id,
    termo: def.termo,
    versao: def.versao,
    hash_conteudo: hash,
    conteudo: texto,
    dados_parte: contexto.dados,
    escolhas,
    aceite_arbitragem: aceiteArbitragem,
    email_confirmado: usuario.email,
    ip,
    navegador,
    aceito_em: aceitoEm.toISOString(),
  });
  if (error) return { ok: false, erro: "Não conseguimos registrar o aceite. Tente de novo." };
  await servico.from("codigos_confirmacao").update({ usado_em: aceitoEm.toISOString() }).eq("id", registro.id);

  // 4. Aceite da Política de Privacidade e, no Termo de Adesão, os consentimentos da cláusula 8.3.
  if (parceria) {
    await supabase.from("consentimentos").insert([{ tipo: "lgpd", aceito: true }]);
  } else {
    const e = escolhas as Escolhas;
    await supabase.from("consentimentos").insert([
      { tipo: "lgpd", aceito: true },
      { tipo: "conexoes", aceito: e.conexoes },
      { tipo: "mapa", aceito: e.mapa !== "nao", opcao: e.mapa === "nao" ? null : e.mapa },
      { tipo: "gravacao", aceito: e.gravacao },
    ]);
  }

  // 5. Cópia por e-mail (não bloqueia o aceite se o e-mail falhar).
  const completo = termoComRegistro(texto, { aceitoEm, emailConfirmado: usuario.email, ip, hash, versao: def.versao });
  const { assunto, html } = emailCopiaTermo(
    contexto.dados.nome,
    await marked.parse(completo),
    parceria ? "Termo de Parceria" : "Termo de Adesão",
  );
  await enviarEmail(usuario.email, assunto, html);

  revalidatePath("/termo");
  revalidatePath("/");
  return { ok: true };
}
