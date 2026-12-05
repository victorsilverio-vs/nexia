import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Marca } from "@/components/marca";
import { bloqueado } from "@/lib/assinatura/acesso";
import { meuAcesso } from "@/lib/assinatura/servidor";
import { exigirUsuario } from "@/lib/auth/sessao";
import { linkWhatsapp } from "@/lib/cancelamento";
import estilos from "../entrar/entrar.module.css";

export const metadata: Metadata = { title: "Acesso suspenso" };

/** Para onde vai quem está com o acesso suspenso (atraso) ou encerrado (cancelamento). */
export default async function PaginaAcesso() {
  const usuario = await exigirUsuario();
  const acesso = await meuAcesso();
  if (!bloqueado(acesso)) redirect("/");
  const suspenso = acesso.tipo === "suspenso";
  const nome = usuario.nome.trim() || "membro da NEXIA";
  const whatsapp = linkWhatsapp(
    process.env.WHATSAPP_CANCELAMENTO,
    suspenso
      ? `Olá! Meu nome é ${nome} e meu acesso à NEXIA está suspenso pela mensalidade em aberto. Pode me ajudar a regularizar?`
      : `Olá! Meu nome é ${nome}, minha assinatura da NEXIA foi encerrada e eu gostaria de voltar.`,
  );

  return (
    <main className={estilos.pagina}>
      <section className={estilos.cartao}>
        <Marca />
        <h1>{suspenso ? "Acesso suspenso" : "Assinatura encerrada"}</h1>
        <p className={estilos.subtitulo}>
          {suspenso
            ? "Sua mensalidade está em aberto há mais de 5 dias, e o acesso fica suspenso até o pagamento (cláusula 3.4 do Termo de Adesão). Seus dados continuam guardados. Assim que o Asaas confirmar o pagamento, tudo volta a abrir."
            : "Sua assinatura foi cancelada e o prazo de 30 dias para baixar os documentos terminou. Se quiser voltar, fale com a equipe."}
        </p>
        {suspenso ? <p>O boleto ou Pix está no e-mail que o Asaas enviou. Se não achar, fale com a equipe.</p> : null}
        {whatsapp ? (
          <a className="botao botao-primario" href={whatsapp}>
            Falar com a equipe no WhatsApp
          </a>
        ) : null}
        <form action="/sair" method="post">
          <button type="submit" className="botao">
            Sair
          </button>
        </form>
      </section>
      <p className={estilos.rodape}>NEXIA · Ecossistema VS</p>
    </main>
  );
}
