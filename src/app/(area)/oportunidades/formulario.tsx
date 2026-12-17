"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CAMPOS, TIPOS, type CamposOportunidade, type TipoOportunidade } from "@/lib/oportunidades/regras";
import { salvarOportunidade } from "./acoes";
import o from "./oportunidades.module.css";

const UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");

/** Formulário da oportunidade (novo ou ajuste). Campos controlados: o React 19 limpa formulários soltos. */
export function FormularioOportunidade({ id, inicial }: { id: string | null; inicial?: CamposOportunidade }) {
  const [c, setC] = useState<CamposOportunidade>(
    inicial ?? { tipo: "", titulo: "", resumo: "", uf: "", cidade: "", bairro: "", endereco: "", link_mapa: "", dados: {} },
  );
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const router = useRouter();
  const mudar = (x: Partial<CamposOportunidade>) => setC((v) => ({ ...v, ...x }));
  const mudarDado = (chave: string, valor: string | string[]) => setC((v) => ({ ...v, dados: { ...v.dados, [chave]: valor } }));
  const tipo = c.tipo as TipoOportunidade | "";

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    iniciar(async () => {
      const r = await salvarOportunidade(id, c);
      if (!r.ok) return setErro(r.erro);
      router.push(`/oportunidades/${r.id ?? id}?salva=1`);
    });
  }

  return (
    <form className={o.formulario} onSubmit={enviar}>
      {id ? null : (
        <fieldset>
          <legend>Tipo de oportunidade</legend>
          {(Object.keys(TIPOS) as TipoOportunidade[]).map((t) => (
            <label key={t} className={o.marcar}>
              <input type="radio" name="tipo" checked={c.tipo === t} onChange={() => mudar({ tipo: t, dados: {} })} />
              <span>
                <strong>{TIPOS[t].rotulo}</strong>
                <br />
                <span className={o.ajuda}>{TIPOS[t].ajuda}</span>
              </span>
            </label>
          ))}
        </fieldset>
      )}

      {tipo ? (
        <>
          <label>
            Título
            <input value={c.titulo} onChange={(e) => mudar({ titulo: e.target.value })} maxLength={120} required />
          </label>
          <label>
            Descrição
            <textarea
              rows={4}
              value={c.resumo}
              onChange={(e) => mudar({ resumo: e.target.value })}
              maxLength={2000}
              placeholder="O essencial para alguém decidir se quer conversar."
              required
            />
          </label>
          <div className={o.linha}>
            <label>
              Estado
              <select value={c.uf} onChange={(e) => mudar({ uf: e.target.value })} required>
                <option value="">Escolha</option>
                {UFS.map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            </label>
            <label>
              Cidade
              <input value={c.cidade} onChange={(e) => mudar({ cidade: e.target.value })} maxLength={80} required />
            </label>
            <label>
              Bairro {tipo === "terreno" ? "" : "(opcional)"}
              <input value={c.bairro} onChange={(e) => mudar({ bairro: e.target.value })} maxLength={80} />
            </label>
          </div>
          <fieldset>
            <legend>Localização exata {tipo === "terreno" ? "" : "(opcional)"}</legend>
            <p className={o.ajuda} style={{ margin: 0 }}>
              O ponto no mapa aparece para quem vê a oportunidade na vitrine. O endereço por extenso e os documentos só aparecem
              para quem você aceitar.
            </p>
            <label>
              Endereço
              <input value={c.endereco} onChange={(e) => mudar({ endereco: e.target.value })} maxLength={300} />
            </label>
            <label>
              Link do mapa (Google Maps)
              <input
                value={c.link_mapa}
                onChange={(e) => mudar({ link_mapa: e.target.value })}
                maxLength={500}
                placeholder="https://maps.app.goo.gl/..."
              />
            </label>
          </fieldset>

          {CAMPOS[tipo].map((campo) => {
            const valor = c.dados[campo.chave];
            const rotulo = `${campo.rotulo}${campo.obrigatorio ? "" : " (opcional)"}`;
            if (campo.tipo === "multi") {
              const marcados = Array.isArray(valor) ? valor : valor ? [valor] : [];
              return (
                <fieldset key={campo.chave}>
                  <legend>{rotulo}</legend>
                  {Object.entries(campo.opcoes).map(([k, r]) => (
                    <label key={k} className={o.marcar}>
                      <input
                        type="checkbox"
                        checked={marcados.includes(k)}
                        onChange={(e) =>
                          mudarDado(campo.chave, e.target.checked ? [...marcados, k] : marcados.filter((x) => x !== k))
                        }
                      />
                      {r}
                    </label>
                  ))}
                </fieldset>
              );
            }
            if (campo.tipo === "opcao") {
              return (
                <label key={campo.chave}>
                  {rotulo}
                  <select value={String(valor ?? "")} onChange={(e) => mudarDado(campo.chave, e.target.value)}>
                    <option value="">Escolha</option>
                    {Object.entries(campo.opcoes).map(([k, r]) => (
                      <option key={k} value={k}>
                        {r}
                      </option>
                    ))}
                  </select>
                  {campo.ajuda ? <span className={o.ajuda}>{campo.ajuda}</span> : null}
                </label>
              );
            }
            return (
              <label key={campo.chave}>
                {rotulo}
                {campo.tipo === "numero" && campo.unidade ? ` (${campo.unidade})` : ""}
                <input
                  value={String(valor ?? "")}
                  inputMode={campo.tipo === "numero" ? "decimal" : undefined}
                  onChange={(e) => mudarDado(campo.chave, e.target.value)}
                  maxLength={campo.tipo === "texto" ? (campo.max ?? 500) : 20}
                />
                {campo.ajuda ? <span className={o.ajuda}>{campo.ajuda}</span> : null}
              </label>
            );
          })}

          {tipo === "terreno" ? (
            <p className={o.ajuda}>
              Depois de salvar, anexe a matrícula e fotos na página da oportunidade. Terreno com relação documentada, matrícula
              anexada, estudo de viabilidade e certidões verificadas ganha o selo de informação completa.
            </p>
          ) : null}
          {erro ? (
            <p role="alert" className={o.erro}>
              {erro}
            </p>
          ) : null}
          <div className={o.acoes}>
            <button type="submit" className="botao botao-primario" disabled={pendente}>
              {pendente ? "Salvando…" : "Enviar para análise"}
            </button>
          </div>
          <p className={o.ajuda}>O Victor analisa antes de a oportunidade aparecer para os outros membros e parceiros.</p>
        </>
      ) : null}
    </form>
  );
}
