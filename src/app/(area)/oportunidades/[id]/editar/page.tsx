import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirUsuarioComTermo } from "@/lib/termos/servidor";
import { ehTipo } from "@/lib/oportunidades/regras";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "../../../paginas.module.css";
import { FormularioOportunidade } from "../../formulario";

export const metadata: Metadata = { title: "Ajustar oportunidade" };

export default async function PaginaEditarOportunidade({ params }: { params: Promise<{ id: string }> }) {
  const usuario = await exigirUsuarioComTermo(["membro", "parceiro"]);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await criarClienteServidor();
  const [{ data: op }, { data: priv }] = await Promise.all([
    supabase
      .from("oportunidades")
      .select("autor_id, tipo, titulo, resumo, uf, cidade, bairro, dados, status")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("oportunidades_privado").select("endereco, link_mapa").eq("oportunidade_id", id).maybeSingle(),
  ]);
  if (!op || op.autor_id !== usuario.id || !ehTipo(op.tipo) || !["em_analise", "pedido_ajuste"].includes(op.status)) notFound();
  const dados = Object.fromEntries(
    Object.entries((op.dados ?? {}) as Record<string, unknown>)
      .filter(([k]) => k !== "matricula_anexada")
      .map(([k, v]) => [k, Array.isArray(v) ? v.map(String) : String(v)]),
  );
  return (
    <>
      <Link href={`/oportunidades/${id}`}>← Voltar</Link>
      <h1 className={estilos.titulo}>Ajustar oportunidade</h1>
      <FormularioOportunidade
        id={id}
        inicial={{
          tipo: op.tipo,
          titulo: op.titulo,
          resumo: op.resumo,
          uf: op.uf,
          cidade: op.cidade,
          bairro: op.bairro ?? "",
          endereco: priv?.endereco ?? "",
          link_mapa: priv?.link_mapa ?? "",
          dados,
        }}
      />
    </>
  );
}
