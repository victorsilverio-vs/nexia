"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import estilos from "./assinar.module.css";

type Tela = { aba: string; arquivo: string; titulo: string; texto: string; largura: number; altura: number; estreita?: boolean };

const TELAS: Tela[] = [
  {
    aba: "Empreendimento",
    arquivo: "empreendimento.jpg",
    titulo: "O seu empreendimento nas 7 etapas",
    texto: "Cada projeto tem a sua página: em qual etapa está, os dados do terreno e todos os estudos feitos para ele.",
    largura: 1400,
    altura: 875,
  },
  {
    aba: "Dossiê",
    arquivo: "dossie.jpg",
    titulo: "Dossiê: de onde sai o seu plano",
    texto: "Você conta quem é, o que tem e aonde quer chegar. O plano do seu empreendimento é montado a partir daqui.",
    largura: 1400,
    altura: 875,
  },
  {
    aba: "Viabilidade",
    arquivo: "viabilidade.jpg",
    titulo: "Viabilidade de prédio",
    texto:
      "Lucro, VPL, TIR, exposição de caixa e quanto capital o projeto precisa, com a leitura do resultado em português claro.",
    largura: 1400,
    altura: 875,
  },
  {
    aba: "27 cenários",
    arquivo: "cenarios.jpg",
    titulo: "27 cenários antes de decidir",
    texto:
      "Venda lenta ou rápida, obra mais cara ou mais barata, preço otimista ou pessimista. Você vê onde o número fecha e onde aperta.",
    largura: 1400,
    altura: 875,
  },
  {
    aba: "Loteamento",
    arquivo: "loteamento.jpg",
    titulo: "Viabilidade de loteamento",
    texto: "Estudo próprio para loteamento aberto ou condomínio de lotes, com VPL, exposição máxima e captação.",
    largura: 1400,
    altura: 875,
  },
  {
    aba: "Hotel",
    arquivo: "hotel.jpg",
    titulo: "Viabilidade de hotel e resort",
    texto: "Renda, multipropriedade ou modelo híbrido, com diária, ocupação e retorno do investidor.",
    largura: 1400,
    altura: 875,
  },
  {
    aba: "Business plan",
    arquivo: "bp-capa.jpg",
    titulo: "Business plan com a sua marca",
    texto: "O estudo vira um business plan pronto para levar a sócio, investidor ou banco, com o seu logo e as suas cores.",
    largura: 1400,
    altura: 875,
  },
  {
    aba: "No celular",
    arquivo: "celular.jpg",
    titulo: "No celular",
    texto: "Tudo funciona no celular, para consultar o projeto onde você estiver.",
    largura: 585,
    altura: 1267,
    estreita: true,
  },
];

/** Telas da plataforma em abas: uma por vez; clicar na imagem abre em tamanho grande. */
export function TelasDaPlataforma() {
  const [ativa, setAtiva] = useState(0);
  const [ampliada, setAmpliada] = useState(false);
  const tela = TELAS[ativa];
  const src = `/assinar/telas/${tela.arquivo}`;

  useEffect(() => {
    if (!ampliada) return;
    const fechar = (e: KeyboardEvent) => e.key === "Escape" && setAmpliada(false);
    window.addEventListener("keydown", fechar);
    return () => window.removeEventListener("keydown", fechar);
  }, [ampliada]);

  function teclaNaAba(e: React.KeyboardEvent, i: number) {
    const passo = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!passo) return;
    e.preventDefault();
    const proxima = (i + passo + TELAS.length) % TELAS.length;
    setAtiva(proxima);
    document.getElementById(`aba-tela-${proxima}`)?.focus();
  }

  return (
    <div>
      <div className={estilos.abas} role="tablist" aria-label="Telas da plataforma">
        {TELAS.map((t, i) => (
          <button
            key={t.arquivo}
            id={`aba-tela-${i}`}
            type="button"
            role="tab"
            aria-selected={i === ativa}
            aria-controls="painel-tela"
            tabIndex={i === ativa ? 0 : -1}
            className={estilos.aba}
            onClick={() => setAtiva(i)}
            onKeyDown={(e) => teclaNaAba(e, i)}
          >
            {t.aba}
          </button>
        ))}
      </div>

      <div id="painel-tela" role="tabpanel" aria-labelledby={`aba-tela-${ativa}`} className={estilos.painelTela}>
        <div className={estilos.textoTela}>
          <h3>{tela.titulo}</h3>
          <p>{tela.texto}</p>
          <p className={estilos.dicaAmpliar}>Toque na imagem para ver em tamanho grande.</p>
        </div>
        <button
          type="button"
          className={`${estilos.imagemTela} ${tela.estreita ? estilos.imagemEstreita : ""}`}
          onClick={() => setAmpliada(true)}
          aria-label={`Ampliar: ${tela.titulo}`}
        >
          <Image
            key={tela.arquivo}
            src={src}
            alt={tela.titulo}
            width={tela.largura}
            height={tela.altura}
            sizes={tela.estreita ? "300px" : "(min-width: 900px) 760px, 100vw"}
            loading="lazy"
          />
        </button>
      </div>

      {ampliada ? (
        <div
          className={estilos.ampliada}
          role="dialog"
          aria-modal="true"
          aria-label={tela.titulo}
          onClick={() => setAmpliada(false)}
        >
          <button type="button" className={estilos.fecharAmpliada} onClick={() => setAmpliada(false)}>
            Fechar
          </button>
          <Image
            src={src}
            alt={tela.titulo}
            width={tela.largura}
            height={tela.altura}
            sizes="100vw"
            className={estilos.imagemAmpliada}
          />
        </div>
      ) : null}
    </div>
  );
}
