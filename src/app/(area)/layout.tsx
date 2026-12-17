import Link from "next/link";
import { redirect } from "next/navigation";
import { bloqueado, type Acesso } from "@/lib/assinatura/acesso";
import { meuAcesso } from "@/lib/assinatura/servidor";
import { Marca } from "@/components/marca";
import { menuPara, ROTULO_PAPEL } from "@/lib/auth/papeis";
import { exigirUsuario } from "@/lib/auth/sessao";
import { contarIndicacoesNovas, indicacoesComoCliente } from "@/lib/negocios/servidor";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "./area.module.css";

/** Moldura das telas logadas: cabeçalho, menu por papel e sair. */
export default async function LayoutArea({ children }: { children: React.ReactNode }) {
  const usuario = await exigirUsuario();
  let cupula = false;
  let acordos = false;
  let empreendimentos = false;
  let novos = 0;
  if (usuario.papel === "membro" || usuario.papel === "parceiro" || usuario.papel === "admin") {
    const supabase = await criarClienteServidor();
    const [{ data }, { count }, indicacoes] = await Promise.all([
      usuario.papel === "membro"
        ? supabase.from("membros_cupula").select("perfil_id").eq("perfil_id", usuario.id).maybeSingle()
        : Promise.resolve({ data: null }),
      // O RLS só devolve os acordos da própria pessoa já enviados.
      supabase.from("acordos_comerciais").select("id", { count: "exact", head: true }).eq("perfil_id", usuario.id),
      // Indicações recebidas e ainda não abertas (o admin recebe as feitas para a VS).
      contarIndicacoesNovas(supabase, usuario.id),
    ]);
    // Membro indicado como cliente e ainda sem responder também conta como novidade.
    const aResponder =
      usuario.papel === "membro" ? (await indicacoesComoCliente(supabase)).filter((x) => x.aceite === "pendente").length : 0;
    novos = indicacoes + aResponder;
    cupula = Boolean(data);
    acordos = Boolean(count);
    if (usuario.papel === "parceiro") {
      const { count: emps } = await supabase
        .from("participacoes")
        .select("empreendimento_id", { count: "exact", head: true })
        .eq("membro_id", usuario.id);
      empreendimentos = Boolean(emps);
    }
  }
  const menu = menuPara(usuario.papel, { cupula, acordos, empreendimentos }).map((i) =>
    i.href === "/negocios" ? { ...i, novos } : i,
  );
  // Assinatura em atraso há mais de 5 dias ou cancelada há mais de 30: só a página de aviso abre.
  const assinante = usuario.papel === "membro" || usuario.papel === "parceiro";
  const acesso: Acesso = assinante ? await meuAcesso() : { tipo: "liberado" };
  if (bloqueado(acesso)) redirect("/acesso");

  return (
    <div className={estilos.moldura}>
      <header className={estilos.cabecalho}>
        <div className={estilos.faixa}>
          <Link href="/" aria-label="Início" className={estilos.logo}>
            <Marca escuro />
          </Link>
          <div className={estilos.usuario}>
            <span className={estilos.nomeUsuario}>{usuario.nome || usuario.email}</span>
            <span className="etiqueta">{ROTULO_PAPEL[usuario.papel]}</span>
            <form action="/sair" method="post">
              <button type="submit" className={estilos.sair}>
                Sair
              </button>
            </form>
          </div>
        </div>
        {menu.length > 1 ? (
          <nav aria-label="Principal" className={estilos.menu}>
            <ul className={estilos.menuItens}>
              {menu.map((item) => (
                <li key={item.href}>
                  <Link href={item.href}>
                    {item.rotulo}
                    {item.novos ? (
                      <span className={estilos.novos} aria-label={`${item.novos} nova(s)`}>
                        {item.novos}
                      </span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </header>
      <main className={estilos.conteudo}>
        {acesso.tipo === "atraso" ? (
          <p className={estilos.alerta} role="status">
            Sua mensalidade está em aberto. Para não perder o acesso, pague até {dataBR(acesso.suspendeEm, -1)}. O boleto ou Pix
            está no e-mail do Asaas; dúvidas, fale com a equipe NEXIA.
          </p>
        ) : acesso.tipo === "cancelada" ? (
          <p className={estilos.alerta} role="status">
            Sua assinatura foi cancelada. Você pode baixar seus documentos e estudos até {dataBR(acesso.ate)}.
          </p>
        ) : null}
        {children}
      </main>
      {usuario.papel === "membro" || usuario.papel === "parceiro" ? (
        <footer className={estilos.rodape}>
          <Link href="/cancelar">Pedido de cancelamento</Link>
        </footer>
      ) : null}
    </div>
  );
}

/** Data em Brasília; `ajusteDias` -1 mostra o último dia antes do instante dado. */
function dataBR(d: Date, ajusteDias = 0) {
  return new Date(d.getTime() + ajusteDias * 86_400_000).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}
