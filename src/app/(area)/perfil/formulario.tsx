"use client";

import { useState, useTransition } from "react";
import { UFS } from "@/lib/dossie/perguntas";
import { formatarWhatsapp } from "@/lib/membros/validacao";
import { SERVICOS_PARCEIRO, type PerfilParceiro } from "@/lib/parceiros/perfil";
import estilos from "@/components/parceiros/parceiros.module.css";
import { salvarPerfilParceiro, type EstadoPerfil } from "./acoes";

export function FormularioPerfilParceiro({ inicial }: { inicial: PerfilParceiro }) {
  // Envio manual (sem `action`) para o formulário não ser limpo quando há erro.
  const [estado, setEstado] = useState<EstadoPerfil>(null);
  const [salvando, iniciar] = useTransition();
  const enviar = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    iniciar(async () => setEstado(await salvarPerfilParceiro(null, fd)));
  };
  const [nacional, setNacional] = useState(inicial.atuacaoNacional);
  const [outro, setOutro] = useState(inicial.servicos.includes("outro"));
  const erros = estado && !estado.ok ? (estado.erros ?? {}) : {};
  const erro = (c: string) => (erros[c] ? <span className={estilos.erroCampo}>{erros[c]}</span> : null);

  return (
    <form onSubmit={enviar} className={`cartao ${estilos.form}`}>
      <label>
        Nome que os membros vão ver
        <span className={estilos.ajuda}>O nome da empresa ou o seu nome profissional.</span>
        <input type="text" name="nome_publico" defaultValue={inicial.nomePublico} maxLength={120} required />
        {erro("nome_publico")}
      </label>

      <fieldset>
        <legend>Serviços que você oferece</legend>
        <div className={estilos.opcoes}>
          {SERVICOS_PARCEIRO.map((s) => (
            <label key={s.valor} className={estilos.marcar}>
              <input
                type="checkbox"
                name="servicos"
                value={s.valor}
                defaultChecked={inicial.servicos.includes(s.valor)}
                onChange={s.valor === "outro" ? (e) => setOutro(e.target.checked) : undefined}
              />
              {s.rotulo}
            </label>
          ))}
        </div>
        {erro("servicos")}
        {outro ? (
          <label>
            Qual outro serviço?
            <input type="text" name="servicos_outro" defaultValue={inicial.servicosOutro} maxLength={200} />
            {erro("servicos_outro")}
          </label>
        ) : null}
      </fieldset>

      <fieldset>
        <legend>Onde você atende</legend>
        <label className={estilos.marcar}>
          <input type="checkbox" name="atuacao_nacional" checked={nacional} onChange={(e) => setNacional(e.target.checked)} />
          Atendo o Brasil todo
        </label>
        {!nacional ? (
          <div className={estilos.ufs}>
            {UFS.map((uf) => (
              <label key={uf} className={estilos.marcar}>
                <input type="checkbox" name="ufs" value={uf} defaultChecked={inicial.ufs.includes(uf)} />
                {uf}
              </label>
            ))}
          </div>
        ) : null}
        {erro("ufs")}
        <label>
          Cidades ou regiões (opcional)
          <input
            type="text"
            name="regioes_detalhe"
            defaultValue={inicial.regioesDetalhe}
            maxLength={500}
            placeholder="Ex.: Goiânia e entorno, interior de SP"
          />
        </label>
      </fieldset>

      <label>
        O que você faz
        <span className={estilos.ajuda}>Em poucas linhas, para um incorporador entender se você resolve o problema dele.</span>
        <textarea name="descricao" defaultValue={inicial.descricao} maxLength={2000} rows={5} />
        {erro("descricao")}
      </label>

      <label>
        Condição especial para membros NEXIA
        <span className={estilos.ajuda}>
          Pelo Termo de Parceria, vale para todo cliente indicado. Ex.: 10% de desconto na primeira contratação.
        </span>
        <textarea name="condicao_membros" defaultValue={inicial.condicaoMembros} maxLength={1000} rows={2} />
        {erro("condicao_membros")}
      </label>

      <label>
        Cases (opcional)
        <span className={estilos.ajuda}>Projetos em que você atuou, com cidade e números quando puder.</span>
        <textarea name="cases" defaultValue={inicial.cases} maxLength={3000} rows={4} />
      </label>

      <fieldset>
        <legend>Contatos que aparecem para os membros</legend>
        <label>
          Nome de quem atende
          <input type="text" name="contato_nome" defaultValue={inicial.contatoNome} maxLength={120} />
        </label>
        <label>
          WhatsApp
          <input
            name="contato_whatsapp"
            type="tel"
            inputMode="tel"
            defaultValue={formatarWhatsapp(inicial.contatoWhatsapp)}
            placeholder="(62) 99999-0000"
          />
          {erro("contato_whatsapp")}
        </label>
        <label>
          E-mail
          <input name="contato_email" type="email" defaultValue={inicial.contatoEmail} maxLength={200} />
          {erro("contato_email")}
        </label>
        <label>
          Site (opcional)
          <input type="text" name="site" defaultValue={inicial.site} maxLength={300} placeholder="www.suaempresa.com.br" />
          {erro("site")}
        </label>
        <label>
          Instagram (opcional)
          <input type="text" name="instagram" defaultValue={inicial.instagram} maxLength={100} placeholder="@suaempresa" />
          {erro("instagram")}
        </label>
      </fieldset>

      {estado ? (
        <p className={estado.ok ? estilos.ok : estilos.erro} role="status">
          {estado.ok ? "Perfil salvo." : estado.erro}
        </p>
      ) : null}
      <button type="submit" className="botao botao-primario" disabled={salvando}>
        {salvando ? "Salvando…" : "Salvar perfil"}
      </button>
    </form>
  );
}
