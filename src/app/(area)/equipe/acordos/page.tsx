import type { Metadata } from "next";
import Link from "next/link";
import estilosAcordos from "@/components/acordos/acordos.module.css";
import { ROTULO_STATUS_ACORDO, formatarPercentual, type StatusAcordo } from "@/lib/acordos/acordo";
import { deLinha } from "@/lib/acordos/servidor";
import { ROTULO_PAPEL, type Papel } from "@/lib/auth/papeis";
import { exigirUsuario } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "../../paginas.module.css";

export const metadata: Metadata = { title: "Acordos comerciais" };

const FILTROS_STATUS: { valor: string; rotulo: string; status: StatusAcordo[] }[] = [
  { valor: "", rotulo: "Em vigor e esperando aceite", status: ["aceito", "enviado"] },
  { valor: "aceito", rotulo: "Só em vigor", status: ["aceito"] },
  { valor: "enviado", rotulo: "Só esperando aceite", status: ["enviado"] },
  { valor: "rascunho", rotulo: "Rascunhos", status: ["rascunho"] },
  { valor: "todos", rotulo: "Todos, com histórico", status: ["rascunho", "enviado", "aceito", "substituido", "cancelado"] },
];

const data = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "");

/** Visão rápida de todos os acordos comerciais (ex.: "todos os corretores e seus percentuais"). */
export default async function PaginaAcordosEquipe({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; papel?: string }>;
}) {
  await exigirUsuario(["admin", "equipe"]);
  const { q = "", status = "", papel = "" } = await searchParams;
  const filtro = FILTROS_STATUS.find((f) => f.valor === status) ?? FILTROS_STATUS[0];
  const busca = q.trim().toLowerCase().slice(0, 80);

  const supabase = await criarClienteServidor();
  const { data: linhas } = await supabase
    .from("acordos_comerciais")
    .select(
      "id, perfil_id, versao, linhas, condicoes, status, criado_em, enviado_em, aceito_em, encerrado_em, aceite_id, perfis!acordos_comerciais_perfil_id_fkey(nome, email, papel)",
    )
    .in("status", filtro.status)
    .order("criado_em", { ascending: false })
    .limit(500);

  type Pessoa = { nome: string; email: string; papel: Papel };
  const lista = (linhas ?? [])
    .map((l) => ({ acordo: deLinha(l as never), pessoa: (Array.isArray(l.perfis) ? l.perfis[0] : l.perfis) as Pessoa | null }))
    .filter(({ pessoa }) => !papel || pessoa?.papel === papel)
    .filter(({ acordo, pessoa }) => {
      if (!busca) return true;
      const texto = [
        pessoa?.nome,
        pessoa?.email,
        acordo.condicoes,
        ...acordo.linhas.flatMap((x) => [x.servico, x.base, x.observacao]),
      ]
        .join(" ")
        .toLowerCase();
      return texto.includes(busca);
    });

  return (
    <>
      <h1 className={estilos.titulo}>Acordos comerciais</h1>
      <p>
        Condições específicas de membros e parceiros. Para criar ou mudar um acordo, abra a ficha da pessoa (Membros ou Parceiros)
        e use a seção <strong>Acordos comerciais</strong>.
      </p>
      <form method="get" className={estilosAcordos.filtros}>
        <label>
          Buscar
          <input type="text" name="q" defaultValue={q} placeholder="Ex.: corretagem, crédito, nome" />
        </label>
        <label>
          Quem
          <select name="papel" defaultValue={papel}>
            <option value="">Membros e parceiros</option>
            <option value="membro">Só membros</option>
            <option value="parceiro">Só parceiros</option>
          </select>
        </label>
        <label>
          Situação
          <select name="status" defaultValue={filtro.valor}>
            {FILTROS_STATUS.map((f) => (
              <option key={f.valor} value={f.valor}>
                {f.rotulo}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="botao">
          Filtrar
        </button>
      </form>

      {lista.length ? (
        <div className={estilosAcordos.rolagem}>
          <table className={estilosAcordos.tabela}>
            <thead>
              <tr>
                <th>Pessoa</th>
                <th>Condições</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              {lista.map(({ acordo, pessoa }) => {
                const ficha =
                  pessoa?.papel === "parceiro" ? `/equipe/parceiros/${acordo.perfilId}` : `/equipe/membros/${acordo.perfilId}`;
                return (
                  <tr key={acordo.id}>
                    <td>
                      <Link href={`${ficha}#acordos`}>{pessoa?.nome || pessoa?.email || "—"}</Link>
                      <br />
                      <span className={estilosAcordos.ajuda}>{pessoa ? ROTULO_PAPEL[pessoa.papel] : ""}</span>
                    </td>
                    <td>
                      {acordo.linhas.map((l, i) => (
                        <div key={i}>
                          {l.servico}: <strong>{formatarPercentual(l.percentual)}</strong> sobre {l.base}
                          {l.observacao ? ` (${l.observacao})` : ""}
                        </div>
                      ))}
                      {acordo.condicoes ? <div className={estilosAcordos.ajuda}>{acordo.condicoes}</div> : null}
                    </td>
                    <td>
                      v{acordo.versao} · {ROTULO_STATUS_ACORDO[acordo.status]}
                      <br />
                      <span className={estilosAcordos.ajuda}>
                        {acordo.status === "aceito"
                          ? data(acordo.aceitoEm)
                          : acordo.status === "enviado"
                            ? `enviado ${data(acordo.enviadoEm)}`
                            : data(acordo.criadoEm)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className={estilos.vazio}>Nenhum acordo com esse filtro.</p>
      )}
    </>
  );
}
