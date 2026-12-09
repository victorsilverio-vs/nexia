import type { Metadata } from "next";
import Link from "next/link";
import { formatarNumeroFundador, numeroFundador } from "@/lib/assinatura/fundador";
import { carregarSalas } from "@/lib/encontros";
import { criarClienteServico } from "@/lib/supabase/servico";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { exigirUsuarioComTermo } from "@/lib/termos/servidor";
import b from "./bem-vindo.module.css";

export const metadata: Metadata = { title: "Bem-vindo" };

/** Número na turma fundadora: entradas pelas ofertas de lançamento, só de membros. Lê só datas e ids. */
async function numeroNaTurma(membroId: string): Promise<number | null> {
  const servico = criarClienteServico();
  const { data: entradas } = await servico.from("assinaturas").select("membro_id, iniciada_em").eq("ciclo", "lancamento_3m");
  const ids = (entradas ?? []).map((e) => e.membro_id as string);
  if (!ids.length) return null;
  const { data: membros } = await servico.from("perfis").select("id").in("id", ids).eq("papel", "membro");
  const sao = new Set((membros ?? []).map((m) => m.id as string));
  return numeroFundador(
    (entradas ?? [])
      .filter((e) => sao.has(e.membro_id as string))
      .map((e) => ({ membroId: e.membro_id as string, iniciadaEm: String(e.iniciada_em) })),
    membroId,
  );
}

export default async function PaginaBemVindo() {
  const usuario = await exigirUsuarioComTermo(["admin", "equipe", "membro"]);
  const membro = usuario.papel === "membro";
  const primeiroNome = usuario.nome.split(" ")[0] || "";
  // Equipe e admin veem como prévia, com um número de exemplo.
  const numero = membro ? await numeroNaTurma(usuario.id) : 7;
  const live = (await carregarSalas(await criarClienteServidor())).find((s) => s.tipo === "live");

  return (
    <section className={b.tela}>
      {numero ? <p className={b.selo}>Membro fundador nº {formatarNumeroFundador(numero)}</p> : null}
      <h1 className={b.titulo}>
        {numero ? "Bem-vindo à turma fundadora" : "Bem-vindo à NEXIA"}
        {primeiroNome ? `, ${primeiroNome}.` : "."}
      </h1>
      {numero ? (
        <>
          <p className={b.lead}>
            Você chegou antes de todo mundo. A NEXIA nasce agora, e quem está aqui desde o começo ajuda a construir o que vai ser
            o maior hub de desenvolvimento imobiliário do país.
          </p>
          <p className={b.texto}>
            Isso tem peso: as primeiras conexões, os primeiros projetos validados e os primeiros negócios do hub saem desta turma.
          </p>
        </>
      ) : (
        <p className={b.lead}>Daqui para frente, o seu empreendimento tem alguém do lado, etapa por etapa.</p>
      )}

      <h2 className={b.subtitulo}>Seus primeiros passos</h2>
      <ol className={b.passos}>
        <li>
          <strong>Preencha o dossiê inteiro.</strong> Leva uns 30 minutos e fica salvo enquanto você responde. É dele que sai o
          seu plano nas 7 etapas, revisado por mim antes de chegar a você. Quer ser parceiro do Hub de Negócios? A primeira tela
          do dossiê tem a candidatura.
        </li>
        <li>
          <strong>Guarde a Live NEXIA na agenda.</strong> {live?.quando ?? "Toda quarta, às 18h."} Escolha um dos seus projetos e
          candidate como estudo de caso na aba Encontros.
        </li>
        <li>
          <strong>Dúvida vai nas notas, não no WhatsApp.</strong> Dúvida boa vira pauta da Live e do Board e serve para todo
          mundo.
        </li>
      </ol>

      <div className={b.acoes}>
        <Link href="/dossie" className="botao botao-primario">
          Começar meu dossiê
        </Link>
        <Link href="/" className="botao">
          Ver a plataforma
        </Link>
      </div>
      <p className={b.assinatura}>Victor Silvério</p>
    </section>
  );
}
