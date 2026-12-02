import Link from "next/link";
import { ROTULO_PLANO } from "@/lib/auth/papeis";
import { exigirUsuarioComTermo } from "@/lib/termos/servidor";
import { carregarDossie, formatarData } from "@/lib/dossie/carregar";
import { dossieVazio, progresso } from "@/lib/dossie/validacao";
import { linkAgendamento } from "@/lib/site";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "./paginas.module.css";

function contarAbertas(supabase: Awaited<ReturnType<typeof criarClienteServidor>>, de: string | null) {
  const q = supabase.from("pendencias").select("id", { count: "exact", head: true }).eq("status", "aberta");
  return de ? q.eq("atribuida_a", de) : q.is("atribuida_a", null);
}

export default async function Inicio({ searchParams }: { searchParams: Promise<{ acesso?: string }> }) {
  const usuario = await exigirUsuarioComTermo();
  const { acesso } = await searchParams;
  const primeiroNome = usuario.nome.split(" ")[0];
  const dossie = usuario.papel === "membro" ? await carregarDossie(await criarClienteServidor(), usuario.id) : null;
  const agenda = linkAgendamento();
  const supabase = await criarClienteServidor();
  const [{ data: emps }, { count: abertas }] = await Promise.all([
    usuario.papel === "membro"
      ? supabase.from("empreendimentos").select("id, nome").order("criado_em").limit(5)
      : Promise.resolve({ data: null }),
    usuario.papel === "membro"
      ? Promise.resolve({ count: 0 })
      : contarAbertas(supabase, usuario.papel === "admin" ? null : usuario.id),
  ]);

  return (
    <>
      {acesso === "negado" ? (
        <p className={estilos.aviso} role="alert">
          Essa área não está disponível para o seu perfil.
        </p>
      ) : null}

      <h1 className={estilos.titulo}>{primeiroNome ? `Olá, ${primeiroNome}.` : "Olá."}</h1>

      {usuario.papel === "membro" ? (
        <div className={estilos.grade}>
          <section className="cartao">
            <h2>Seu dossiê</h2>
            {dossie?.status === "enviado" ? (
              <>
                <p>Enviado em {formatarData(dossie.enviadoEm).slice(0, 10)}. Próximo passo: a reunião inicial com o Victor.</p>
                {agenda ? (
                  <a href={agenda} target="_blank" rel="noreferrer" className="botao botao-primario">
                    Agendar reunião
                  </a>
                ) : (
                  <Link href="/dossie" className="botao">
                    Ver respostas
                  </Link>
                )}
              </>
            ) : dossie && !dossieVazio(dossie.respostas) ? (
              <>
                <p>{progresso(dossie.respostas)}% preenchido. Suas respostas ficam salvas: continue de onde parou.</p>
                <Link href="/dossie" className="botao botao-primario">
                  Continuar dossiê
                </Link>
              </>
            ) : (
              <>
                <p>É por ele que começamos: você, seu momento e seus empreendimentos. Reserve uns 30 minutos; dá para fazer aos poucos.</p>
                <Link href="/dossie" className="botao botao-primario">
                  Começar dossiê
                </Link>
              </>
            )}
          </section>
          {emps?.length ? (
            <section className="cartao">
              <h2>{emps.length > 1 ? "Seus empreendimentos" : "Seu empreendimento"}</h2>
              <p>{emps.map((e) => e.nome).join(", ")}</p>
              <Link href={emps.length > 1 ? "/empreendimentos" : `/empreendimentos/${emps[0].id}`} className="botao">
                Abrir
              </Link>
            </section>
          ) : null}
          <section className="cartao">
            <h2>Live NEXIA</h2>
            <p>Toda quarta, às 18h. Casos reais e aulas.</p>
          </section>
          {usuario.planoAssinatura ? (
            <section className="cartao">
              <h2>Seu plano</h2>
              <p>{ROTULO_PLANO[usuario.planoAssinatura]}</p>
            </section>
          ) : null}
        </div>
      ) : (
        <div className={estilos.grade}>
          <section className="cartao">
            <h2>Membros</h2>
            <p>Cadastro e acompanhamento dos membros.</p>
            <Link href="/equipe" className="botao">
              Abrir
            </Link>
          </section>
          {usuario.papel === "equipe" ? (
            <section className="cartao">
              <h2>Pendências</h2>
              <p>{abertas ? `${abertas} delegada(s) a você.` : "Nada delegado a você agora."}</p>
              <Link href="/equipe/pendencias" className="botao botao-primario">
                Abrir
              </Link>
            </section>
          ) : null}
          {usuario.papel === "admin" ? (
            <section className="cartao">
              <h2>Mesa do Victor</h2>
              <p>{abertas ? `${abertas} pendência(s) esperando por você.` : "Nada esperando por você."}</p>
              <Link href="/mesa" className="botao botao-primario">
                Abrir a Mesa
              </Link>
            </section>
          ) : null}
        </div>
      )}
    </>
  );
}
