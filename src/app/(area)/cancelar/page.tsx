import type { Metadata } from "next";
import { linkWhatsapp, mensagemWhatsapp, type PedidoCancelamento } from "@/lib/cancelamento";
import { exigirUsuarioComTermo } from "@/lib/termos/servidor";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "../paginas.module.css";
import c from "./cancelar.module.css";
import { FormularioCancelamento } from "./formulario";

export const metadata: Metadata = { title: "Cancelar assinatura" };

export default async function PaginaCancelar() {
  const usuario = await exigirUsuarioComTermo(["membro", "parceiro"]);
  const supabase = await criarClienteServidor();
  // O RLS deixa o membro ver as próprias solicitações.
  const { data } = await supabase
    .from("pendencias")
    .select("detalhes, status, criada_em, resposta")
    .eq("membro_id", usuario.id)
    .eq("detalhes->>tipo", "cancelamento")
    .order("criada_em", { ascending: false })
    .limit(1);
  const ultimo = data?.[0];
  const quando = (d: string) => new Date(d).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

  return (
    <>
      <h1 className={estilos.titulo}>Cancelar assinatura</h1>
      {ultimo?.status === "aberta" ? (
        <div className={c.cartao}>
          <h2>Seu pedido está em andamento</h2>
          <p>
            Pedido registrado em {quando(ultimo.criada_em)}. A Mariana, da equipe NEXIA, vai falar com você pelo WhatsApp para
            concluir. Até lá, seu acesso continua normal.
          </p>
          <PedidoNoWhatsapp nome={usuario.nome} pedido={ultimo.detalhes as PedidoCancelamento} />
        </div>
      ) : (
        <>
          <div className={c.intro}>
            <p>
              Sentimos muito que você esteja pensando em sair. O cancelamento é feito com a equipe: responda abaixo e a Mariana
              fala com você pelo WhatsApp para concluir.
            </p>
            <p className={c.discreto}>
              Pelo Termo de Adesão, o pedido feito aqui vale a partir de hoje. Feito até 5 dias antes do próximo vencimento, não
              há cobrança dos meses seguintes. Nos 7 primeiros dias da adesão, a devolução é integral.
            </p>
          </div>
          {ultimo ? (
            <p className={c.discreto}>
              Último pedido, de {quando(ultimo.criada_em)}: {ultimo.status === "resolvida" ? "concluído" : "não seguiu adiante"}
              {ultimo.resposta ? `. ${ultimo.resposta}` : "."}
            </p>
          ) : null}
          <FormularioCancelamento />
        </>
      )}
    </>
  );
}

function PedidoNoWhatsapp({ nome, pedido }: { nome: string; pedido: PedidoCancelamento }) {
  const link = linkWhatsapp(process.env.WHATSAPP_CANCELAMENTO, mensagemWhatsapp(nome, pedido));
  return link ? (
    <div>
      <a className="botao" href={link}>
        Mandar a mensagem de novo no WhatsApp
      </a>
    </div>
  ) : null;
}
