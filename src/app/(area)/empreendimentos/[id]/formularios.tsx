"use client";

import { useActionState, useState, useTransition } from "react";
import { UFS } from "@/lib/dossie/perguntas";
import { ETAPAS } from "@/lib/empreendimentos/do-dossie";
import {
  adicionarParticipante,
  atualizarEmpreendimento,
  liberarBusinessPlan,
  removerParticipante,
  solicitar,
  type Resultado,
} from "../acoes";
import estilos from "../empreendimentos.module.css";

function Mensagem({ r }: { r: Resultado | null }) {
  if (!r) return null;
  return (
    <p className={r.ok ? estilos.ok : estilos.erro} role="status">
      {r.ok ? r.mensagem : r.erro}
    </p>
  );
}

const OPCOES_PAPEL = (
  <>
    <option value="socio">Sócio</option>
    <option value="parceiro_projeto">Parceiro de projeto</option>
    <option value="titular">Titular</option>
  </>
);

export function FormularioSolicitacao({ empreendimentoId }: { empreendimentoId: string }) {
  const [tipo, setTipo] = useState<"incluir_participante" | "alteracao">("incluir_participante");
  const [estado, acao, pendente] = useActionState(solicitar.bind(null, empreendimentoId), null);

  return (
    <form action={acao} className={estilos.formulario}>
      <div className={estilos.abas} role="radiogroup" aria-label="O que você precisa?">
        <label>
          <input
            type="radio"
            name="tipo"
            value="incluir_participante"
            checked={tipo === "incluir_participante"}
            onChange={() => setTipo("incluir_participante")}
          />
          Incluir sócio ou parceiro
        </label>
        <label>
          <input
            type="radio"
            name="tipo"
            value="alteracao"
            checked={tipo === "alteracao"}
            onChange={() => setTipo("alteracao")}
          />
          Corrigir ou atualizar dados
        </label>
      </div>
      {tipo === "incluir_participante" ? (
        <>
          <div className={estilos.duas}>
            <label>
              Nome
              <input name="nome" required minLength={2} maxLength={120} />
            </label>
            <label>
              E-mail (se tiver)
              <input name="email" type="email" maxLength={200} />
            </label>
            <label>
              Papel
              <select name="papel" defaultValue="socio">
                {OPCOES_PAPEL}
              </select>
            </label>
            <label>
              Participação % (opcional)
              <input name="percentual" inputMode="decimal" maxLength={6} />
            </label>
          </div>
          <label>
            Observação
            <textarea name="observacao" rows={2} maxLength={1000} />
          </label>
        </>
      ) : (
        <label>
          O que precisa mudar?
          <textarea
            name="pedido"
            rows={3}
            required
            minLength={5}
            maxLength={2000}
            placeholder="Ex.: a área do terreno é 2.400 m², não 2.000."
          />
        </label>
      )}
      <button type="submit" className="botao botao-primario" disabled={pendente}>
        {pendente ? "Enviando..." : "Enviar solicitação"}
      </button>
      <Mensagem r={estado} />
    </form>
  );
}

type Dados = {
  nome: string;
  cidade: string | null;
  uf: string | null;
  bairro: string | null;
  area_terreno: number | null;
  situacao_terreno: string | null;
  etapa_atual: number | null;
  ideia?: boolean;
};

export function FormularioEdicao({ empreendimentoId, dados }: { empreendimentoId: string; dados: Dados }) {
  const [estado, acao, pendente] = useActionState(atualizarEmpreendimento.bind(null, empreendimentoId), null);
  return (
    <form action={acao} className={estilos.formulario}>
      <label>
        Nome
        <input name="nome" defaultValue={dados.nome} required maxLength={200} />
      </label>
      <div className={estilos.duas}>
        <label>
          Cidade
          <input name="cidade" defaultValue={dados.cidade ?? ""} maxLength={120} />
        </label>
        <label>
          UF
          <select name="uf" defaultValue={dados.uf ?? ""}>
            <option value="">—</option>
            {UFS.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </label>
        <label>
          Bairro
          <input name="bairro" defaultValue={dados.bairro ?? ""} maxLength={120} />
        </label>
        <label>
          Área do terreno (m²)
          <input name="area_terreno" inputMode="decimal" defaultValue={dados.area_terreno?.toString().replace(".", ",") ?? ""} />
        </label>
      </div>
      <label>
        Situação do terreno
        <input name="situacao_terreno" defaultValue={dados.situacao_terreno ?? ""} maxLength={300} />
      </label>
      <label>
        Etapa atual
        <select name="etapa_atual" defaultValue={dados.etapa_atual ?? ""}>
          <option value="">Ainda não definida</option>
          {ETAPAS.map((e, i) => (
            <option key={e} value={i + 1}>
              {i + 1}. {e}
            </option>
          ))}
        </select>
      </label>
      <label style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
        <input type="checkbox" name="ideia" defaultChecked={Boolean(dados.ideia)} />
        Ainda é pesquisa de cidade (desmarque quando virar empreendimento)
      </label>
      <button type="submit" className="botao botao-primario" disabled={pendente}>
        {pendente ? "Salvando..." : "Salvar"}
      </button>
      <Mensagem r={estado} />
    </form>
  );
}

export function FormularioParticipante({ empreendimentoId }: { empreendimentoId: string }) {
  const [estado, acao, pendente] = useActionState(adicionarParticipante.bind(null, empreendimentoId), null);
  return (
    <form action={acao} className={estilos.formulario}>
      <div className={estilos.duas}>
        <label>
          E-mail de quem já é membro
          <input name="email" type="email" required maxLength={200} />
        </label>
        <label>
          Papel
          <select name="papel" defaultValue="socio">
            {OPCOES_PAPEL}
          </select>
        </label>
        <label>
          Participação % (opcional)
          <input name="percentual" inputMode="decimal" maxLength={6} />
        </label>
      </div>
      <button type="submit" className="botao" disabled={pendente}>
        {pendente ? "Incluindo..." : "Incluir participante"}
      </button>
      <Mensagem r={estado} />
    </form>
  );
}

export function BotaoRemover({ empreendimentoId, membroId, nome }: { empreendimentoId: string; membroId: string; nome: string }) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  return (
    <span>
      <button
        type="button"
        className={estilos.link}
        disabled={pendente}
        onClick={() => {
          if (!confirm(`Tirar ${nome} deste empreendimento?`)) return;
          iniciar(async () => {
            const r = await removerParticipante(empreendimentoId, membroId);
            setErro(r.ok ? null : r.erro);
          });
        }}
      >
        Remover
      </button>
      {erro ? <span className={estilos.erro}> {erro}</span> : null}
    </span>
  );
}

/** Admin libera ou retira o business plan do membro neste empreendimento. */
export function BotaoLiberarBP({ empreendimentoId, liberado }: { empreendimentoId: string; liberado: boolean }) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  return (
    <span>
      <button
        type="button"
        className="botao"
        disabled={pendente}
        onClick={() => {
          if (liberado && !confirm("Retirar o business plan do membro? O que ele fez fica guardado; só some da tela dele."))
            return;
          iniciar(async () => {
            const r = await liberarBusinessPlan(empreendimentoId, !liberado);
            setErro(r.ok ? null : r.erro);
          });
        }}
      >
        {pendente ? "Salvando…" : liberado ? "Retirar do membro" : "Liberar para o membro"}
      </button>
      {erro ? <span className={estilos.erro}> {erro}</span> : null}
    </span>
  );
}
