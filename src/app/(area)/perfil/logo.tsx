"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import estilos from "@/components/parceiros/parceiros.module.css";
import { BUCKET_LOGO, TIPOS_LOGO, caminhoLogo, problemaNaLogo } from "@/lib/parceiros/perfil";
import { criarClienteNavegador } from "@/lib/supabase/navegador";
import { salvarLogoParceiro } from "./acoes";

/** O parceiro envia, troca ou tira a própria logomarca (aparece no cartão do Hub). */
export function LogoParceiro({ perfilId, url }: { perfilId: string; url: string | null }) {
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const router = useRouter();

  async function enviar(arquivo: File | undefined) {
    if (!arquivo) return;
    setErro(null);
    const problema = problemaNaLogo(arquivo);
    if (problema) return setErro(problema);
    setEnviando(true);
    const caminho = caminhoLogo(perfilId, arquivo.type, crypto.randomUUID());
    const { error } = await criarClienteNavegador()
      .storage.from(BUCKET_LOGO)
      .upload(caminho, arquivo, { contentType: arquivo.type });
    if (error) {
      setEnviando(false);
      return setErro("Não conseguimos enviar a logo. Tente de novo.");
    }
    const r = await salvarLogoParceiro(caminho);
    setEnviando(false);
    if (!r.ok) return setErro(r.erro);
    router.refresh();
  }

  async function tirar() {
    if (!confirm("Tirar a logo do seu perfil?")) return;
    setEnviando(true);
    const r = await salvarLogoParceiro(null);
    setEnviando(false);
    if (!r.ok) return setErro(r.erro);
    router.refresh();
  }

  return (
    <section className="cartao" style={{ marginBottom: 24 }}>
      <h2>Sua logomarca</h2>
      <div className={estilos.logoForm}>
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- link assinado do Storage, temporário
          <img src={url} alt="Sua logo" className={estilos.logoGrande} />
        ) : (
          <p className={estilos.detalhe}>Sem logo ainda. Ela aparece ao lado do seu nome no Hub de Parceiros.</p>
        )}
        <label className="botao">
          {enviando ? "Enviando…" : url ? "Trocar logo" : "Enviar logo"}
          <input
            type="file"
            accept={TIPOS_LOGO.join(",")}
            hidden
            disabled={enviando}
            onChange={(e) => {
              void enviar(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        {url ? (
          <button type="button" className="botao" onClick={tirar} disabled={enviando}>
            Tirar logo
          </button>
        ) : null}
      </div>
      <p className={estilos.detalhe}>PNG, JPG ou WEBP, até 2 MB. Prefira fundo branco ou transparente e formato quadrado.</p>
      {erro ? (
        <p role="alert" style={{ color: "var(--erro)" }}>
          {erro}
        </p>
      ) : null}
    </section>
  );
}
