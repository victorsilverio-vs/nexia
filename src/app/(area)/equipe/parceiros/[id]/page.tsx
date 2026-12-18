import { MODELOS_CONDICAO_PARCEIRO } from "@/lib/acordos/modelos";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CartaoParceiro } from "@/components/parceiros/cartao";
import { linksDasLogos } from "@/lib/parceiros/logos";
import { exigirUsuario } from "@/lib/auth/sessao";
import { formatarData } from "@/lib/dossie/carregar";
import { formatarWhatsapp } from "@/lib/membros/validacao";
import { perfilCompleto, type LinhaParceiro } from "@/lib/parceiros/perfil";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { TERMO_PARCERIA, formatarDocumento } from "@/lib/termos/termo";
import estilos from "../../../paginas.module.css";
import estilosEquipe from "../../equipe.module.css";
import { BotoesParceiro } from "./botoes";
import { QuadroCondicoes } from "@/components/condicoes/quadro";
import { carregarCondicoes } from "@/components/condicoes/servidor";
import { mesDoProximoVencimento } from "@/lib/assinatura/condicoes";
import { FormularioCondicao } from "../../membros/[id]/condicao";
import { PainelAcordos } from "@/components/acordos/painel-equipe";
import { PainelIndicacao } from "@/components/indicacoes/painel-equipe";
import { carregarIndicacao } from "@/components/indicacoes/servidor";
import { carregarAcordos } from "@/lib/acordos/servidor";

export const metadata: Metadata = { title: "Parceiro" };

const STATUS: Record<string, string> = { ativa: "Em dia", atrasada: "Atrasada", cancelada: "Cancelada" };

export default async function PaginaParceiro({ params }: { params: Promise<{ id: string }> }) {
  const usuario = await exigirUsuario(["admin", "equipe"]);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await criarClienteServidor();
  const { data: perfil } = await supabase
    .from("perfis")
    .select("id, nome, email, whatsapp, papel, convidado_em")
    .eq("id", id)
    .maybeSingle();
  if (!perfil || perfil.papel !== "parceiro") notFound();

  const [{ data: hub }, { data: aceite }, { data: contrato }, { data: assinatura }, acordos] = await Promise.all([
    supabase.from("parceiros").select("*").eq("perfil_id", id).maybeSingle(),
    supabase
      .from("aceites_termo")
      .select("versao, aceito_em, aceite_arbitragem")
      .eq("perfil_id", id)
      .eq("termo", TERMO_PARCERIA.termo)
      .order("aceito_em", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("dados_contratuais")
      .select("tipo_pessoa, nome, documento, condicao_promocional")
      .eq("perfil_id", id)
      .maybeSingle(),
    supabase
      .from("assinaturas")
      .select("origem, status, ultimo_pagamento_em, ciclo, asaas_assinatura_id")
      .eq("membro_id", id)
      .order("iniciada_em", { ascending: false })
      .limit(1)
      .maybeSingle(),
    carregarAcordos(supabase, id),
  ]);
  const condicoes = await carregarCondicoes(supabase, id);
  const logoUrl = hub ? ((await linksDasLogos(supabase, [hub as LinhaParceiro])).get(id) ?? null) : null;
  const indicacao = await carregarIndicacao(supabase, id);
  const p = hub as LinhaParceiro | null;

  return (
    <>
      <Link href="/equipe/parceiros" className={estilosEquipe.voltar}>
        ← Parceiros
      </Link>
      <h1 className={estilos.titulo}>{p?.nome_publico || perfil.nome || perfil.email}</h1>

      <div className={estilosEquipe.blocos}>
        <section className="cartao">
          <h2>Cadastro</h2>
          <p>
            {perfil.nome || "Sem nome"} · {perfil.email}
            {perfil.whatsapp ? ` · ${formatarWhatsapp(perfil.whatsapp)}` : ""}
          </p>
          <p>
            <strong>Contrato:</strong>{" "}
            {contrato?.documento
              ? `${contrato.nome} · ${contrato.tipo_pessoa === "pj" ? "CNPJ" : "CPF"} ${formatarDocumento(contrato.documento)}`
              : "dados ainda não preenchidos"}
          </p>
          <p>
            <strong>Termo de Parceria:</strong>{" "}
            {aceite ? (
              <>
                aceito em {formatarData(aceite.aceito_em)} ({aceite.versao}
                {aceite.aceite_arbitragem ? ", com arbitragem" : ", foro de Brasília"}) ·{" "}
                <Link href={`/equipe/membros/${id}/termo`}>ver termo aceito</Link>
              </>
            ) : (
              "ainda não aceito"
            )}
          </p>
          <p>
            <strong>Contribuição de Parceria:</strong>{" "}
            {assinatura
              ? `${assinatura.origem} · ${STATUS[assinatura.status] ?? assinatura.status}${
                  assinatura.ultimo_pagamento_em
                    ? ` · último pagamento em ${formatarData(assinatura.ultimo_pagamento_em).slice(0, 10)}`
                    : ""
                }`
              : "sem pagamento registrado pelo Asaas (cadastro manual ou permuta)"}
          </p>
          {!aceite && perfil.convidado_em ? <p>Convidado em {formatarData(perfil.convidado_em).slice(0, 10)}.</p> : null}
          <FormularioCondicao
            membroId={perfil.id}
            condicao={contrato?.condicao_promocional ?? ""}
            bloqueado={Boolean(aceite)}
            rotulo="Condição da Contribuição de Parceria (cláusula 6.7.1)"
            modelos={MODELOS_CONDICAO_PARCEIRO}
            exemplo="Ex.: isenção da Contribuição de Parceria da Cláusula 6.7 enquanto vigorar o Acordo Comercial com Taxa de Negócio de 10% (dez por cento) sobre os Negócios Originados"
          />
        </section>

        <section className="cartao">
          <h2>Perfil no Hub</h2>
          <p>
            {p?.visivel
              ? "Visível para os membros."
              : p && perfilCompleto(p)
                ? "Completo, ainda não publicado. Revise abaixo e publique."
                : "O parceiro ainda não completou o perfil."}
          </p>
          <BotoesParceiro perfilId={id} visivel={Boolean(p?.visivel)} temPerfil={Boolean(p)} admin={usuario.papel === "admin"} />
        </section>
      </div>

      <section className="cartao" id="acordos" style={{ marginTop: 16 }}>
        <h2>Acordos comerciais (Matriz Comercial)</h2>
        <PainelAcordos perfilId={id} acordos={acordos} comModelos />
      </section>

      <section className="cartao" id="indicacao" style={{ marginTop: 16 }}>
        <h2>Indicação e indicados</h2>
        <PainelIndicacao perfilId={id} dados={indicacao} />
      </section>

      <section className="cartao" id="condicoes" style={{ marginTop: 16 }}>
        <h2>Condições da Contribuição de Parceria</h2>
        <QuadroCondicoes
          perfilId={id}
          condicoes={condicoes}
          parceiro
          admin={usuario.papel === "admin"}
          primeiroMes={mesDoProximoVencimento()}
          semMensalidade={!assinatura?.asaas_assinatura_id && assinatura?.ciclo !== "lancamento_3m"}
        />
      </section>

      {p ? (
        <>
          <h2 className={estilosEquipe.subtitulo}>Como os membros veem</h2>
          <CartaoParceiro p={p} logoUrl={logoUrl} />
        </>
      ) : null}
    </>
  );
}
