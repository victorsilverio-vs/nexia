import type { Metadata } from "next";
import Link from "next/link";
import { ROTULO_STATUS_NEGOCIO, STATUS_ABERTOS, dataBR, moeda, parado } from "@/lib/negocios/regras";
import { listarNegocios, nomesDePessoas, type Negocio } from "@/lib/negocios/servidor";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { exigirUsuarioComTermo } from "@/lib/termos/servidor";
import { CartaoChavePix } from "@/components/pix/chave-pix";
import type { ChavePix } from "@/lib/pagamentos/pix";
import estilos from "../paginas.module.css";
import n from "./negocios.module.css";

export const metadata: Metadata = { title: "Negócios" };

const FILTROS = [
  { valor: "abertos", rotulo: "Em andamento" },
  { valor: "parados", rotulo: "Parados há +15 dias" },
  { valor: "conferir", rotulo: "Fechados a conferir" },
  { valor: "conferidos", rotulo: "Conferidos" },
  { valor: "todos", rotulo: "Todos" },
] as const;
type Filtro = (typeof FILTROS)[number]["valor"];

function filtrar(lista: Negocio[], f: Filtro, agora: Date): Negocio[] {
  switch (f) {
    case "abertos":
      return lista.filter((x) => STATUS_ABERTOS.includes(x.status));
    case "parados":
      return lista.filter((x) => parado(x.status, x.status_em, agora));
    case "conferir":
      return lista.filter((x) => x.status === "fechado" && !x.conferido_em);
    case "conferidos":
      return lista.filter((x) => Boolean(x.conferido_em));
    default:
      return lista;
  }
}

function Item({ x, nomes, papelNaLinha, agora }: { x: Negocio; nomes: Map<string, string>; papelNaLinha: string; agora: Date }) {
  const prestador = nomes.get(x.prestador_id) ?? "—";
  const indicador = x.indicador_id
    ? (nomes.get(x.indicador_id) ?? "—")
    : x.indicador_informado
      ? `${x.indicador_informado} (a confirmar)`
      : "Equipe NEXIA";
  return (
    <li>
      <Link href={`/negocios/${x.id}`} className={n.item}>
        <span>
          <strong>
            {x.cliente_nome} · {x.servico}
          </strong>
          <span className={n.detalhe}>
            {papelNaLinha === "prestador"
              ? `Indicado por ${indicador}`
              : papelNaLinha === "indicador"
                ? `Para ${prestador}`
                : `${indicador} → ${prestador}`}
            {" · "}indicado em {dataBR(x.indicado_em)}
            {x.valor_fechado ? ` · ${moeda(x.valor_fechado)}` : ""}
          </span>
        </span>
        <span className={n.selos}>
          <span className="etiqueta">{ROTULO_STATUS_NEGOCIO[x.status]}</span>
          {parado(x.status, x.status_em, agora) ? <span className={`etiqueta ${n.alerta}`}>Atualizar andamento</span> : null}
          {x.status === "fechado" ? (
            <span className={`etiqueta ${x.conferido_em ? n.ok : ""}`}>{x.conferido_em ? "Conferido" : "A conferir"}</span>
          ) : null}
        </span>
      </Link>
    </li>
  );
}

/** Negócios e indicações: o que a pessoa recebeu, o que indicou; a equipe vê todos. */
export default async function PaginaNegocios({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const usuario = await exigirUsuarioComTermo();
  const equipe = usuario.papel === "admin" || usuario.papel === "equipe";
  const supabase = await criarClienteServidor();
  const lista = await listarNegocios(supabase);
  const nomes = await nomesDePessoas(lista.flatMap((x) => [x.prestador_id, x.indicador_id]));
  const agora = new Date();
  const { data: minhaChave } = await supabase
    .from("chaves_pix")
    .select("tipo, chave, titular")
    .eq("perfil_id", usuario.id)
    .maybeSingle();
  const chave = (minhaChave as ChavePix | null) ?? null;

  if (equipe) {
    const { f } = await searchParams;
    const filtro: Filtro = FILTROS.some((x) => x.valor === f) ? (f as Filtro) : "abertos";
    const visiveis = filtrar(lista, filtro, agora);
    return (
      <>
        <h1 className={estilos.titulo}>Negócios</h1>
        <p className={n.intro}>
          Todas as indicações e negócios registrados. Confira os fechamentos: ao conferir, a Taxa de Negócio congela e o negócio o
          prestador passa a ver as chaves Pix e paga cada parte direto.
        </p>
        <div className={n.acoes}>
          <Link className="botao botao-primario" href="/negocios/novo?tipo=equipe">
            Registrar indicação
          </Link>
        </div>
        {usuario.papel === "admin" ? <CartaoChavePix atual={chave} admin /> : null}
        <nav className={n.filtros} aria-label="Filtros">
          {FILTROS.map((x) => (
            <Link key={x.valor} href={`/negocios?f=${x.valor}`} aria-current={x.valor === filtro ? "page" : undefined}>
              {x.rotulo} ({filtrar(lista, x.valor, agora).length})
            </Link>
          ))}
        </nav>
        {visiveis.length ? (
          <ul className={n.lista}>
            {visiveis.map((x) => (
              <Item key={x.id} x={x} nomes={nomes} papelNaLinha="equipe" agora={agora} />
            ))}
          </ul>
        ) : (
          <p className={estilos.vazio}>Nada por aqui.</p>
        )}
      </>
    );
  }

  const recebidos = lista.filter((x) => x.prestador_id === usuario.id);
  const indicados = lista.filter((x) => x.prestador_id !== usuario.id);
  const parados = recebidos.filter((x) => parado(x.status, x.status_em, agora)).length;

  return (
    <>
      <h1 className={estilos.titulo}>Negócios</h1>
      <p className={n.intro}>
        Registre aqui toda indicação que fizer e todo cliente que chegar a você pela NEXIA. A data do registro garante a origem do
        negócio, e quem indica recebe a parte dele quando o negócio fecha.
      </p>
      <div className={n.acoes}>
        <Link className="botao botao-primario" href="/negocios/novo?tipo=indiquei">
          Indicar um cliente
        </Link>
        <Link className="botao" href="/negocios/novo?tipo=recebi">
          Registrar cliente que recebi
        </Link>
      </div>
      <CartaoChavePix atual={chave} />
      {parados ? (
        <p className={estilos.aviso}>
          {parados === 1 ? "1 negociação está" : `${parados} negociações estão`} há mais de 15 dias sem atualização. O contrato
          pede a atualização a cada 15 dias.
        </p>
      ) : null}

      <section className={n.secao}>
        <h2>Clientes que recebi</h2>
        {recebidos.length ? (
          <ul className={n.lista}>
            {recebidos.map((x) => (
              <Item key={x.id} x={x} nomes={nomes} papelNaLinha="prestador" agora={agora} />
            ))}
          </ul>
        ) : (
          <p className={estilos.vazio}>Nenhum cliente registrado ainda.</p>
        )}
      </section>

      <section className={n.secao}>
        <h2>Indicações que fiz</h2>
        {indicados.length ? (
          <ul className={n.lista}>
            {indicados.map((x) => (
              <Item key={x.id} x={x} nomes={nomes} papelNaLinha="indicador" agora={agora} />
            ))}
          </ul>
        ) : (
          <p className={estilos.vazio}>Nenhuma indicação ainda. Conhece alguém que precisa de um parceiro da NEXIA? Indique.</p>
        )}
      </section>
    </>
  );
}
