"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import estilosDossie from "@/components/dossie/dossie.module.css";
import { candidatarAoHub, registrarConversa } from "./acoes";

/**
 * Link para a agenda da conversa com o Victor. É uma por membro: ao abrir a agenda fica registrado
 * e, na próxima visita, o botão não aparece mais. Sem destaque (botão comum).
 */
export function BotaoConversa({ agenda, rotulo = "Agendar conversa com o Victor" }: { agenda: string; rotulo?: string }) {
  const router = useRouter();
  return (
    <a
      href={agenda}
      target="_blank"
      rel="noreferrer"
      className="botao"
      onClick={() => {
        void registrarConversa().then(() => router.refresh());
      }}
    >
      {rotulo}
    </a>
  );
}

/** Primeira coisa do dossiê: quem quer ser parceiro do Hub de Negócios se candidata aqui, em vez do dossiê de membro. */
export function CandidaturaHub() {
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <section className={`cartao ${estilosDossie.candidatura}`}>
      <div>
        <h2>Quer ser parceiro do Hub de Negócios?</h2>
        <p className={estilosDossie.ajuda}>
          Se você presta serviço ao mercado (corretagem, crédito, projeto, jurídico, obra) e quer atender os membros da NEXIA,
          candidate-se aqui. Nesse caso, você não precisa preencher o dossiê de membro agora.
        </p>
        {erro ? (
          <p className={estilosDossie.erro} role="alert">
            {erro}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        className="botao"
        disabled={pendente}
        onClick={() => {
          if (!window.confirm("Registrar sua candidatura a parceiro do Hub de Negócios?")) return;
          iniciar(async () => {
            const r = await candidatarAoHub();
            if (r.ok) router.refresh();
            else setErro(r.erro);
          });
        }}
      >
        Quero me candidatar ao Hub de Negócios
      </button>
    </section>
  );
}
