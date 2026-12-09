"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { confirmarAceite, enviarCodigo, salvarDadosContratuais, type Resultado } from "./acoes";
import estilos from "./termo.module.css";

type Dados = {
  tipoPessoa: "pf" | "pj";
  nome: string;
  documento: string;
  endereco: string;
  representanteNome?: string;
  representanteCpf?: string;
  representanteCargo?: string;
};

type Props = {
  titulo: string;
  dados: Dados;
  dadosOk: boolean;
  previaHtml: string;
  email: string;
  parceria?: boolean;
};

export function FluxoTermo({ titulo, dados, dadosOk, previaHtml, email, parceria = false }: Props) {
  const [editando, setEditando] = useState(!dadosOk);
  return (
    <div className={estilos.caixa}>
      <p className={estilos.passo}>{editando ? "Passo 1 de 2" : "Passo 2 de 2"}</p>
      <h1>{titulo}</h1>
      <p className={estilos.intro}>
        Antes de começar, precisamos formalizar a sua {parceria ? "parceria" : "adesão"}. É rápido: confira seus dados, leia o
        termo{parceria ? "" : ", faça suas escolhas"} e confirme com um código enviado para <strong>{email}</strong>.
      </p>
      {editando ? (
        <FormularioDados dados={dados} parceria={parceria} aoSalvar={() => setEditando(false)} />
      ) : (
        <LeituraEAceite
          previaHtml={previaHtml}
          pj={dados.tipoPessoa === "pj"}
          parceria={parceria}
          aoEditar={() => setEditando(true)}
        />
      )}
    </div>
  );
}

function FormularioDados({ dados, parceria, aoSalvar }: { dados: Dados; parceria: boolean; aoSalvar: () => void }) {
  const router = useRouter();
  const [tipo, setTipo] = useState(dados.tipoPessoa);
  const [estado, acao, salvando] = useActionState<Resultado | null, FormData>(async (anterior, fd) => {
    const r = await salvarDadosContratuais(anterior, fd);
    if (r.ok) {
      router.refresh();
      aoSalvar();
    }
    return r;
  }, null);
  const erros = estado && !estado.ok ? (estado.erros ?? {}) : {};
  const v = estado && !estado.ok ? (estado.valores ?? {}) : {};
  const valor = (campo: string, padrao?: string) => v[campo] ?? padrao ?? "";

  return (
    // A chave recria o formulário a cada resposta, com o que a pessoa digitou como valor inicial.
    <form key={estado ? JSON.stringify(v) + (estado.ok ? "ok" : "erro") : "inicial"} action={acao} className={estilos.formulario}>
      <h2>Seus dados para o contrato</h2>
      <fieldset className={estilos.tipo}>
        <legend>O contrato fica em nome de</legend>
        <label className={tipo === "pf" ? estilos.marcado : undefined}>
          <input type="radio" name="tipo_pessoa" value="pf" checked={tipo === "pf"} onChange={() => setTipo("pf")} />
          Pessoa física (CPF)
        </label>
        <label className={tipo === "pj" ? estilos.marcado : undefined}>
          <input type="radio" name="tipo_pessoa" value="pj" checked={tipo === "pj"} onChange={() => setTipo("pj")} />
          Empresa (CNPJ)
        </label>
      </fieldset>
      <label>
        {tipo === "pj" ? "Razão social" : "Nome completo"}
        <input name="nome" type="text" defaultValue={valor("nome", dados.nome)} required maxLength={200} />
        {erros.nome ? <span className={estilos.erroCampo}>{erros.nome}</span> : null}
      </label>
      <label>
        {tipo === "pj" ? "CNPJ" : "CPF"}
        <input
          name="documento"
          type="text"
          inputMode="numeric"
          defaultValue={valor("documento", dados.documento)}
          required
          maxLength={18}
        />
        {erros.documento ? <span className={estilos.erroCampo}>{erros.documento}</span> : null}
      </label>
      <label>
        Endereço completo, com cidade e CEP
        <input name="endereco" type="text" defaultValue={valor("endereco", dados.endereco)} required maxLength={300} />
        {erros.endereco ? <span className={estilos.erroCampo}>{erros.endereco}</span> : null}
      </label>
      {tipo === "pj" ? (
        <>
          <label>
            Nome de quem representa a empresa
            <input
              name="representante_nome"
              type="text"
              defaultValue={valor("representante_nome", dados.representanteNome)}
              maxLength={200}
            />
            {erros.representanteNome ? <span className={estilos.erroCampo}>{erros.representanteNome}</span> : null}
          </label>
          <label>
            CPF de quem representa a empresa
            <input
              name="representante_cpf"
              type="text"
              inputMode="numeric"
              defaultValue={valor("representante_cpf", dados.representanteCpf)}
              maxLength={14}
            />
            {erros.representanteCpf ? <span className={estilos.erroCampo}>{erros.representanteCpf}</span> : null}
          </label>
          {parceria ? (
            <label>
              Cargo de quem representa a empresa
              <input
                name="representante_cargo"
                type="text"
                placeholder="Ex.: sócio-administrador"
                defaultValue={valor("representante_cargo", dados.representanteCargo)}
                maxLength={120}
              />
              {erros.representanteCargo ? <span className={estilos.erroCampo}>{erros.representanteCargo}</span> : null}
            </label>
          ) : null}
        </>
      ) : null}
      {estado && !estado.ok && !Object.keys(erros).length ? <p className={estilos.erro}>{estado.erro}</p> : null}
      <button type="submit" className="botao botao-primario" disabled={salvando}>
        {salvando ? "Salvando…" : "Continuar"}
      </button>
    </form>
  );
}

function LeituraEAceite({
  previaHtml,
  pj,
  parceria,
  aoEditar,
}: {
  previaHtml: string;
  pj: boolean;
  parceria: boolean;
  aoEditar: () => void;
}) {
  const router = useRouter();
  const [conexoes, setConexoes] = useState(true);
  const [mapa, setMapa] = useState<"com_nome" | "anonimo" | "nao">("nao");
  const [gravacao, setGravacao] = useState(true);
  const [arbitragem, setArbitragem] = useState(false);
  const [aceitaTermo, setAceitaTermo] = useState(false);
  const [codigoEnviado, setCodigoEnviado] = useState(false);
  const [codigo, setCodigo] = useState("");
  const [mensagem, setMensagem] = useState<{
    ok: boolean;
    texto: string;
  } | null>(null);
  const [pendente, iniciar] = useTransition();

  const pedirCodigo = () =>
    iniciar(async () => {
      const r = await enviarCodigo();
      if (r.ok) {
        setCodigoEnviado(true);
        setMensagem({
          ok: true,
          texto: "Enviamos um código de 6 dígitos para o seu e-mail.",
        });
      } else setMensagem({ ok: false, texto: r.erro });
    });

  const confirmar = () =>
    iniciar(async () => {
      const r = await confirmarAceite({
        codigo,
        conexoes,
        mapa,
        gravacao,
        aceitaArbitragem: arbitragem,
        aceitaTermo,
      });
      if (r.ok) {
        router.push(parceria ? "/perfil" : "/bem-vindo");
        router.refresh();
      } else setMensagem({ ok: false, texto: r.erro });
    });

  return (
    <div className={estilos.formulario}>
      <div className={estilos.cabecalhoTermo}>
        <h2>Leia o termo</h2>
        <button type="button" className={estilos.link} onClick={aoEditar}>
          Corrigir meus dados
        </button>
      </div>
      <article className={`${estilos.texto} ${estilos.rolagem}`} tabIndex={0} dangerouslySetInnerHTML={{ __html: previaHtml }} />

      {parceria ? null : (
        <fieldset className={estilos.escolhas}>
          <legend>Suas autorizações (cláusula 8.3)</legend>
          <p className={estilos.subtitulo}>Você pode mudar depois, a qualquer momento.</p>
          <label className={estilos.opcao}>
            <input type="checkbox" checked={conexoes} onChange={(e) => setConexoes(e.target.checked)} />
            Autorizo usar meu dossiê para sugerir conexões com outros membros e parceiros.
          </label>
          <p className={estilos.subtitulo}>Exibição do meu empreendimento no NEXIA Maps:</p>
          {(
            [
              ["com_nome", "Exibir com meu nome e o nome do empreendimento"],
              ["anonimo", "Exibir sem identificação (só a região e o tipo de empreendimento)"],
              ["nao", "Não exibir"],
            ] as const
          ).map(([valor, rotulo]) => (
            <label key={valor} className={estilos.opcao}>
              <input type="radio" name="mapa" checked={mapa === valor} onChange={() => setMapa(valor)} />
              {rotulo}
            </label>
          ))}
          <label className={estilos.opcao}>
            <input type="checkbox" checked={gravacao} onChange={(e) => setGravacao(e.target.checked)} />
            Autorizo a gravação e a transcrição da reunião inicial e das reuniões individuais.
          </label>
        </fieldset>
      )}

      {parceria ? (
        <label className={`${estilos.opcao} ${estilos.destaque}`}>
          <input type="checkbox" checked={arbitragem} onChange={(e) => setArbitragem(e.target.checked)} />
          <span>
            <strong>Concordo expressamente com a Cláusula 11 (arbitragem)</strong>, nos termos do art. 4º, § 2º, da Lei nº
            9.307/1996. Opcional: sem esta marcação, vale o foro de Brasília/DF.
          </span>
        </label>
      ) : pj ? (
        <label className={`${estilos.opcao} ${estilos.destaque}`}>
          <input type="checkbox" checked={arbitragem} onChange={(e) => setArbitragem(e.target.checked)} />
          <span>
            <strong>Concordo expressamente com a cláusula 12.2 (arbitragem)</strong>, nos termos do art. 4º, § 2º, da Lei nº
            9.307/1996. Opcional: sem esta marcação, vale o foro de Brasília/DF.
          </span>
        </label>
      ) : null}

      <label className={`${estilos.opcao} ${estilos.aceite}`}>
        <input type="checkbox" checked={aceitaTermo} onChange={(e) => setAceitaTermo(e.target.checked)} />
        <span>
          Li e aceito o {parceria ? "Termo de Parceria" : "Termo de Adesão"} e a{" "}
          <a href="/privacidade" target="_blank" rel="noreferrer">
            Política de Privacidade
          </a>
          .
        </span>
      </label>

      {mensagem ? (
        <p className={mensagem.ok ? estilos.ok : estilos.erro} role="status">
          {mensagem.texto}
        </p>
      ) : null}

      {!codigoEnviado ? (
        <button type="button" className="botao botao-primario" disabled={!aceitaTermo || pendente} onClick={pedirCodigo}>
          {pendente ? "Enviando…" : "Receber código por e-mail"}
        </button>
      ) : (
        <div className={estilos.codigo}>
          <label>
            Código recebido por e-mail
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
            />
          </label>
          <button
            type="button"
            className="botao botao-primario"
            disabled={codigo.length !== 6 || !aceitaTermo || pendente}
            onClick={confirmar}
          >
            {pendente ? "Confirmando…" : "Aceitar e continuar"}
          </button>
          <button type="button" className={estilos.link} disabled={pendente} onClick={pedirCodigo}>
            Reenviar código
          </button>
        </div>
      )}
    </div>
  );
}
