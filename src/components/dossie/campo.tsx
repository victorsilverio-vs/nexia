"use client";

import { reaisCurto, reaisDeMil, UFS, type Pergunta, type Valores } from "@/lib/dossie/perguntas";
import { ajustarCidade, cidadesDe } from "@/lib/dossie/municipios";
import { formatarCnpj } from "@/lib/dossie/validacao";
import estilos from "./dossie.module.css";

type Props = {
  pergunta: Pergunta;
  valor: unknown;
  aoMudar: (valor: unknown) => void;
  prefixoId: string;
  /** Demais respostas da mesma seção (a cidade depende do estado escolhido). */
  valores?: Valores;
};

function Rotulo({ pergunta, htmlFor }: { pergunta: Pergunta; htmlFor?: string }) {
  const conteudo = (
    <>
      {pergunta.rotulo}
      {pergunta.obrigatoria ? <span className={estilos.obrigatoria}> *</span> : null}
    </>
  );
  return htmlFor ? (
    <label htmlFor={htmlFor} className={estilos.rotulo}>
      {conteudo}
    </label>
  ) : (
    <legend className={estilos.rotulo}>{conteudo}</legend>
  );
}

function Ajuda({ texto }: { texto?: string }) {
  return texto ? <p className={estilos.ajuda}>{texto}</p> : null;
}

/** Mostra o valor por extenso e avisa quando parece que a pessoa digitou o valor inteiro num campo em mil. */
function ConferirMil({ valor }: { valor: number }) {
  if (!(valor > 0)) return null;
  if (valor >= 1000) {
    return (
      <p className={estilos.aviso} role="status">
        Este campo é em mil. Vamos considerar {reaisCurto(reaisDeMil(valor))} por mês. Se quis dizer isso, digite{" "}
        {Math.round(valor / 1000).toLocaleString("pt-BR")} para ficar certo.
      </p>
    );
  }
  return <p className={estilos.ajuda}>= {reaisCurto(reaisDeMil(valor))} por mês</p>;
}

const texto = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : "");

/** Campo de uma pergunta do dossiê (exceto anexos, que têm componente próprio). */
export function Campo({ pergunta, valor, aoMudar, prefixoId, valores }: Props) {
  const id = `${prefixoId}-${pergunta.id}`;

  switch (pergunta.tipo) {
    case "texto":
    case "cnpj":
      return (
        <div className={estilos.campo}>
          <Rotulo pergunta={pergunta} htmlFor={id} />
          <Ajuda texto={pergunta.ajuda} />
          <input
            id={id}
            type="text"
            value={pergunta.tipo === "cnpj" ? formatarCnpj(texto(valor)) : texto(valor)}
            inputMode={pergunta.tipo === "cnpj" ? "numeric" : undefined}
            placeholder={pergunta.tipo === "texto" ? pergunta.placeholder : "00.000.000/0000-00"}
            maxLength={pergunta.tipo === "cnpj" ? 18 : (pergunta.max ?? 300)}
            onChange={(e) => aoMudar(pergunta.tipo === "cnpj" ? e.target.value.replace(/\D/g, "") : e.target.value)}
          />
        </div>
      );

    case "textoLongo":
      return (
        <div className={estilos.campo}>
          <Rotulo pergunta={pergunta} htmlFor={id} />
          <Ajuda texto={pergunta.ajuda} />
          <textarea
            id={id}
            rows={4}
            value={texto(valor)}
            placeholder={pergunta.placeholder}
            maxLength={pergunta.max ?? 3000}
            onChange={(e) => aoMudar(e.target.value)}
          />
        </div>
      );

    case "numero":
    case "moeda":
      return (
        <div className={estilos.campo}>
          <Rotulo pergunta={pergunta} htmlFor={id} />
          <Ajuda texto={pergunta.ajuda} />
          <div className={estilos.comUnidade}>
            {pergunta.tipo === "moeda" ? (
              <span className={estilos.unidade}>R$</span>
            ) : pergunta.prefixo ? (
              <span className={estilos.unidade}>{pergunta.prefixo}</span>
            ) : null}
            <input
              id={id}
              type="text"
              inputMode={pergunta.tipo === "numero" && pergunta.inteiro ? "numeric" : "decimal"}
              value={texto(valor)}
              onChange={(e) =>
                aoMudar(e.target.value.replace(pergunta.tipo === "numero" && pergunta.inteiro ? /\D/g : /[^\d,.]/g, ""))
              }
            />
            {pergunta.tipo === "numero" && pergunta.sufixo ? <span className={estilos.unidade}>{pergunta.sufixo}</span> : null}
          </div>
          {pergunta.tipo === "numero" && pergunta.emMil ? <ConferirMil valor={Number(valor)} /> : null}
        </div>
      );

    case "uf":
      return (
        <div className={estilos.campo}>
          <Rotulo pergunta={pergunta} htmlFor={id} />
          <select id={id} value={texto(valor)} onChange={(e) => aoMudar(e.target.value || undefined)}>
            <option value="">Selecione</option>
            {UFS.map((uf) => (
              <option key={uf} value={uf}>
                {uf}
              </option>
            ))}
          </select>
        </div>
      );

    case "cidade": {
      const uf = valores?.[pergunta.campoUf];
      const cidades = cidadesDe(uf);
      // Mesma regra do servidor: corrige "brasilia" para "Brasília", esvazia cidade de outro estado
      // e mantém como opção o texto antigo que não está na lista.
      const selecionada = ajustarCidade(uf, valor) ?? "";
      const fora = selecionada !== "" && !cidades.includes(selecionada);
      return (
        <div className={estilos.campo}>
          <Rotulo pergunta={pergunta} htmlFor={id} />
          <Ajuda texto={pergunta.ajuda ?? (cidades.length ? "Digite as primeiras letras para achar mais rápido." : undefined)} />
          <select id={id} value={selecionada} disabled={!cidades.length} onChange={(e) => aoMudar(e.target.value || undefined)}>
            <option value="">{cidades.length ? "Selecione a cidade" : "Escolha o estado primeiro"}</option>
            {fora ? <option value={selecionada}>{selecionada} (resposta anterior)</option> : null}
            {cidades.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      );
    }

    case "simNao":
      return (
        <fieldset className={estilos.campo}>
          <Rotulo pergunta={pergunta} />
          <Ajuda texto={pergunta.ajuda} />
          <div className={estilos.simNao}>
            {[
              { v: true, r: "Sim" },
              { v: false, r: "Não" },
            ].map((o) => (
              <label key={o.r} className={`${estilos.opcao} ${valor === o.v ? estilos.marcada : ""}`}>
                <input type="radio" name={id} checked={valor === o.v} onChange={() => aoMudar(o.v)} />
                {o.r}
              </label>
            ))}
          </div>
        </fieldset>
      );

    case "escolha":
      return (
        <fieldset className={estilos.campo}>
          <Rotulo pergunta={pergunta} />
          <Ajuda texto={pergunta.ajuda} />
          <div className={estilos.opcoes}>
            {pergunta.opcoes.map((o) => (
              <label key={o.valor} className={`${estilos.opcao} ${valor === o.valor ? estilos.marcada : ""}`}>
                <input type="radio" name={id} checked={valor === o.valor} onChange={() => aoMudar(o.valor)} />
                {o.rotulo}
              </label>
            ))}
          </div>
        </fieldset>
      );

    case "multipla": {
      const marcados = Array.isArray(valor) ? (valor as string[]) : [];
      return (
        <fieldset className={estilos.campo}>
          <Rotulo pergunta={pergunta} />
          <Ajuda texto={pergunta.ajuda ?? "Marque quantas quiser."} />
          <div className={estilos.opcoes}>
            {pergunta.opcoes.map((o) => {
              const marcado = marcados.includes(o.valor);
              return (
                <label key={o.valor} className={`${estilos.opcao} ${marcado ? estilos.marcada : ""}`}>
                  <input
                    type="checkbox"
                    checked={marcado}
                    onChange={() => aoMudar(marcado ? marcados.filter((m) => m !== o.valor) : [...marcados, o.valor])}
                  />
                  {o.rotulo}
                </label>
              );
            })}
          </div>
        </fieldset>
      );
    }

    case "anexos":
      return null;
  }
}
