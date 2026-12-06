import Link from "next/link";
import { formatarWhatsapp } from "@/lib/membros/validacao";
import { rotuloServico, textoRegioes, type LinhaParceiro } from "@/lib/parceiros/perfil";
import estilos from "./parceiros.module.css";

/** Como o parceiro aparece no Hub (vitrine dos membros, prévia do parceiro e ficha da equipe). */
/** `indicar`: na vitrine, mostra o atalho para registrar uma indicação a este parceiro. */
/** `logoUrl`: link temporário da logomarca (quem chama gera). */
export function CartaoParceiro({
  p,
  indicar = false,
  logoUrl = null,
}: {
  p: LinhaParceiro;
  indicar?: boolean;
  logoUrl?: string | null;
}) {
  const servicos = p.servicos.map((s) => (s === "outro" && p.servicos_outro ? p.servicos_outro : rotuloServico(s)));
  const whatsapp = p.contato_whatsapp ? `https://wa.me/${p.contato_whatsapp}` : null;
  return (
    <article className={`cartao ${estilos.cartaoParceiro}`}>
      <div className={estilos.cabecalhoCartao}>
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- link assinado do Storage, temporário
          <img src={logoUrl} alt={`Logo de ${p.nome_publico || "parceiro"}`} className={estilos.logo} />
        ) : null}
        <h2>{p.nome_publico || "Sem nome"}</h2>
      </div>
      <ul className={estilos.servicos} aria-label="Serviços">
        {servicos.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
      <p className={estilos.detalhe}>
        Atende: {textoRegioes(p)}
        {p.regioes_detalhe ? ` · ${p.regioes_detalhe}` : ""}
      </p>
      {p.descricao ? <p>{p.descricao}</p> : null}
      {p.condicao_membros ? (
        <p className={estilos.condicao}>
          <strong>Para membros NEXIA:</strong> {p.condicao_membros}
        </p>
      ) : null}
      {p.cases ? (
        <details>
          <summary>Cases</summary>
          <p>{p.cases}</p>
        </details>
      ) : null}
      <div className={estilos.contatos}>
        {p.contato_nome ? <span>{p.contato_nome}</span> : null}
        {whatsapp ? (
          <a href={whatsapp} target="_blank" rel="noreferrer noopener">
            WhatsApp {formatarWhatsapp(p.contato_whatsapp)}
          </a>
        ) : null}
        {p.contato_email ? <a href={`mailto:${p.contato_email}`}>{p.contato_email}</a> : null}
        {p.site ? (
          <a href={p.site} target="_blank" rel="noreferrer noopener">
            Site
          </a>
        ) : null}
        {p.instagram ? (
          <a href={`https://instagram.com/${p.instagram.replace(/^@/, "")}`} target="_blank" rel="noreferrer noopener">
            {p.instagram}
          </a>
        ) : null}
      </div>
      {indicar ? (
        <p>
          <Link className="botao" href={`/negocios/novo?tipo=indiquei&prestador=${p.perfil_id}`}>
            Indicar um cliente
          </Link>
        </p>
      ) : null}
    </article>
  );
}
