import type { Metadata } from "next";
import { marked } from "marked";
import { TabelaAcordo } from "@/components/acordos/painel-equipe";
import estilosAcordos from "@/components/acordos/acordos.module.css";
import { ROTULO_STATUS_ACORDO } from "@/lib/acordos/acordo";
import { carregarAcordos, montarTexto } from "@/lib/acordos/servidor";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { exigirUsuarioComTermo } from "@/lib/termos/servidor";
import { termoComRegistro } from "@/lib/termos/termo";
import estilos from "../paginas.module.css";
import estilosTermo from "../termo/termo.module.css";
import { AceiteAcordo } from "./aceite";

export const metadata: Metadata = { title: "Acordos comerciais" };

const data = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "");

/** Acordos comerciais da própria pessoa (membro ou parceiro): aceitar o pendente e consultar os aceitos. */
export default async function PaginaAcordos() {
  const usuario = await exigirUsuarioComTermo(["membro", "parceiro"]);
  const supabase = await criarClienteServidor();
  const acordos = await carregarAcordos(supabase, usuario.id);
  const pendente = acordos.find((a) => a.status === "enviado");
  const vigente = acordos.find((a) => a.status === "aceito");
  const historico = acordos.filter((a) => a !== pendente && a !== vigente);

  const htmlPendente = pendente ? await montarTexto(pendente).then((m) => (m ? marked.parse(m.texto) : "")) : "";
  let htmlVigente = "";
  if (vigente?.aceiteId) {
    const { data: prova } = await supabase
      .from("aceites_termo")
      .select("conteudo, aceito_em, email_confirmado, ip, hash_conteudo, versao")
      .eq("id", vigente.aceiteId)
      .maybeSingle();
    if (prova) {
      htmlVigente = await marked.parse(
        termoComRegistro(prova.conteudo, {
          aceitoEm: new Date(prova.aceito_em),
          emailConfirmado: prova.email_confirmado,
          ip: prova.ip,
          hash: prova.hash_conteudo,
          versao: prova.versao,
        }),
      );
    }
  }

  return (
    <>
      <h1 className={estilos.titulo}>Acordos comerciais</h1>
      <p>
        Condições comerciais combinadas entre você e a NEXIA. Quando há um acordo aceito, ele vale no lugar das condições padrão
        do seu termo, no que for diferente.
      </p>

      {pendente ? (
        <section className="cartao" style={{ marginBottom: 16 }}>
          <h2>Versão {pendente.versao}: esperando o seu aceite</h2>
          <article
            className={`${estilosTermo.texto} ${estilosAcordos.texto}`}
            dangerouslySetInnerHTML={{ __html: htmlPendente }}
          />
          <AceiteAcordo acordoId={pendente.id} />
        </section>
      ) : null}

      {vigente ? (
        <section className="cartao" style={{ marginBottom: 16 }}>
          <h2>Em vigor: versão {vigente.versao}</h2>
          <p className={estilosAcordos.ajuda}>Aceito em {data(vigente.aceitoEm)}.</p>
          <TabelaAcordo acordo={vigente} />
          {htmlVigente ? (
            <details>
              <summary>Ver o texto aceito, com o registro do aceite</summary>
              <article
                className={`${estilosTermo.texto} ${estilosAcordos.texto}`}
                dangerouslySetInnerHTML={{ __html: htmlVigente }}
              />
            </details>
          ) : null}
        </section>
      ) : null}

      {!pendente && !vigente ? (
        <p className={estilos.vazio}>Nenhum acordo em vigor: valem as condições padrão do seu termo.</p>
      ) : null}

      {historico.length ? (
        <section className="cartao">
          <h2>Versões anteriores</h2>
          <ul className={estilosAcordos.ajuda}>
            {historico.map((a) => (
              <li key={a.id}>
                Versão {a.versao} · {ROTULO_STATUS_ACORDO[a.status]}
                {a.encerradoEm ? ` em ${data(a.encerradoEm)}` : ""}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
