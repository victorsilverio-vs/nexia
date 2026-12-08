import type { Metadata } from "next";
import Link from "next/link";
import { ResumoDossie } from "@/components/dossie/resumo";
import estilosDossie from "@/components/dossie/dossie.module.css";
import { PAPEIS_DE_MEMBRO, exigirUsuarioComTermo } from "@/lib/termos/servidor";
import { carregarConsentimentos, carregarDossie, formatarData } from "@/lib/dossie/carregar";
import type { TipoConsentimento } from "@/lib/dossie/perguntas";
import { linkAgendamento } from "@/lib/site";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "../paginas.module.css";
import { AssistenteDossie } from "./assistente";
import { BotaoConversa, CandidaturaHub } from "./conversa";

export const metadata: Metadata = { title: "Dossiê" };
// O envio dispara o rascunho da IA em segundo plano (after()); dá tempo para ele terminar.
export const maxDuration = 300;

export default async function PaginaDossie({ searchParams }: { searchParams: Promise<{ secao?: string; como?: string }> }) {
  const usuario = await exigirUsuarioComTermo(PAPEIS_DE_MEMBRO);
  const { secao, como } = await searchParams;
  const supabase = await criarClienteServidor();
  const dossie = await carregarDossie(supabase, usuario.id);

  if (!dossie) {
    return (
      <>
        <h1 className={estilos.titulo}>Dossiê</h1>
        <p className={estilos.vazio}>O dossiê é preenchido pelos membros. Seu perfil não tem dossiê.</p>
      </>
    );
  }

  // Conversa com o Victor: uma por membro; some depois que ele abre a agenda.
  const agenda = dossie.conversaAgendadaEm ? null : linkAgendamento();

  if (dossie.status === "enviado") {
    return (
      <>
        <h1 className={estilos.titulo}>Dossiê enviado</h1>
        <section className={`cartao ${estilosDossie.enviadoCartao}`}>
          <p>
            Recebemos seu dossiê em {formatarData(dossie.enviadoEm)}. É dele que sai o seu plano de ação nas 7 etapas, e você
            recebe um e-mail quando ele estiver pronto.
          </p>
          {agenda ? <BotaoConversa agenda={agenda} /> : null}
        </section>
        <h2 className={estilosDossie.subtitulo}>Suas respostas</h2>
        <ResumoDossie respostas={dossie.respostas} />
      </>
    );
  }

  // Candidato a parceiro do Hub: a conversa com o Victor é a entrevista; o dossiê de membro fica opcional.
  if (dossie.candidaturaHubEm && como !== "membro") {
    return (
      <>
        <h1 className={estilos.titulo}>Candidatura ao Hub de Negócios</h1>
        <section className={`cartao ${estilosDossie.enviadoCartao}`}>
          <p>
            Recebemos sua candidatura em {formatarData(dossie.candidaturaHubEm)}. O próximo passo é uma conversa com o Victor para
            entender o seu trabalho e como ele pode servir aos membros.
          </p>
          {agenda ? (
            <BotaoConversa agenda={agenda} />
          ) : (
            <p className={estilosDossie.ajuda}>
              Agenda aberta em {formatarData(dossie.conversaAgendadaEm)}. Se precisar remarcar, use o link do e-mail de
              confirmação; se não conseguiu concluir o agendamento, fale com a equipe NEXIA.
            </p>
          )}
          <p className={estilosDossie.ajuda}>
            Também vai desenvolver um empreendimento seu? <Link href="/dossie?como=membro">Preencher o dossiê de membro</Link>.
          </p>
        </section>
      </>
    );
  }

  const consentimentos = await carregarConsentimentos(supabase, usuario.id);
  const iniciais = Object.fromEntries(
    Object.entries(consentimentos).map(([tipo, c]) => [tipo, { aceito: c!.aceito, opcao: c!.opcao }]),
  ) as Partial<Record<TipoConsentimento, { aceito: boolean; opcao: string | null }>>;

  return (
    <>
      {dossie.candidaturaHubEm ? null : <CandidaturaHub />}
      <AssistenteDossie
        membroId={usuario.id}
        respostasIniciais={dossie.respostas}
        consentimentosIniciais={iniciais}
        secaoInicial={secao}
        devolvido={Boolean(dossie.devolvidoEm)}
      />
    </>
  );
}
