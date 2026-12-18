import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";

type Indicacao = { nome: string; parceiro: boolean; contando: boolean };
type Aguardando = { nome: string };

/** Cartão do Início (membro e parceiro): quem entrou pelo link de indicação e se está valendo o desconto. */
export async function CartaoIndicacoes({ supabase }: { supabase: SupabaseClient }) {
  const [{ data: ligadas }, { data: aguardando }] = await Promise.all([
    supabase.rpc("minhas_indicacoes"),
    supabase.rpc("minhas_indicacoes_aguardando"),
  ]);
  const lista = (ligadas ?? []) as Indicacao[];
  const espera = (aguardando ?? []) as Aguardando[];
  const valendo = lista.filter((i) => i.contando).length;
  const linhas = [
    ...lista.map((i) => `${i.nome}${i.parceiro ? " (parceiro)" : ""}: ${i.contando ? "vigente" : "sem pagamento em dia"}`),
    ...espera.map((i) => `${i.nome}: aguardando pagamento`),
  ];
  return (
    <section className="cartao">
      <h2>Suas indicações</h2>
      {linhas.length ? (
        <>
          <p>
            {valendo
              ? `${valendo} ${valendo === 1 ? "indicação vigente" : "indicações vigentes"}: ${valendo * 10}% de desconto na sua mensalidade.`
              : "Nenhuma indicação vigente ainda."}
          </p>
          <ul style={{ margin: "0 0 12px", paddingLeft: 18 }}>
            {linhas.slice(0, 6).map((l, n) => (
              <li key={n}>{l}</li>
            ))}
          </ul>
        </>
      ) : (
        <p>Ninguém entrou pelo seu link ainda. Cada indicação pagando vale 10% de desconto na sua mensalidade.</p>
      )}
      <Link href="/indicar" className="botao">
        Ver indique e ganhe
      </Link>
    </section>
  );
}
