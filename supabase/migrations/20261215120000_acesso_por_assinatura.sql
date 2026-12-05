-- Acesso conforme a assinatura (Termo de Adesão):
--   * 3.4: atraso superior a 5 dias suspende o acesso até o pagamento.
--   * 4.4: depois do cancelamento, 30 dias para baixar documentos; depois, acesso encerrado.
-- Quem não tem assinatura (fundadores, cadastrados pela equipe) segue com acesso normal.
-- Só o servidor escreve nas assinaturas (o atraso chega pelo aviso do Asaas; o cancelamento,
-- pela equipe, depois de checar o papel). O membro só consulta a situação da própria assinatura.

alter table public.assinaturas
  add column atrasada_desde date,
  add column cancelada_em   timestamptz,
  add column cancelada_por  uuid references public.perfis (id) on delete set null;

comment on column public.assinaturas.atrasada_desde is 'Vencimento da cobrança em atraso (aviso PAYMENT_OVERDUE do Asaas). Nulo quando em dia.';

alter table public.pagamentos_eventos add column vencimento date;

/** Situação da assinatura de quem está logado: a mais favorável, se houver mais de uma. */
create function public.minha_assinatura()
returns table (status public.status_assinatura, atrasada_desde date, cancelada_em timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select a.status, a.atrasada_desde, a.cancelada_em
  from public.assinaturas a
  where a.membro_id = auth.uid()
  order by (a.status = 'ativa') desc, (a.status = 'atrasada') desc, a.iniciada_em desc
  limit 1
$$;

revoke all on function public.minha_assinatura() from public, anon;
grant execute on function public.minha_assinatura() to authenticated;
