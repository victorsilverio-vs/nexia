-- Casos para a Live (pedido do Victor): o membro candidata um caso para ser analisado na Live de quarta.
--
--   * Só o membro pede, para si, com um pedido em análise por vez. Pode citar um empreendimento de que participa.
--   * Ele escolhe como o caso pode aparecer na Live: com o nome dele, sem identificar, ou só para o Victor.
--   * O admin decide: agendado (com a data da Live), fica para depois ou não cabe na Live, com uma resposta.
--   * Equipe e admin veem todos; o membro vê os próprios.

create table public.casos_live (
  id                uuid primary key default gen_random_uuid(),
  membro_id         uuid not null references public.perfis (id) on delete cascade default auth.uid(),
  empreendimento_id uuid references public.empreendimentos (id) on delete set null,
  titulo            text not null check (length(trim(titulo)) between 3 and 150),
  pedido            text not null check (length(trim(pedido)) between 10 and 3000),
  duvida            text not null check (length(trim(duvida)) between 5 and 1000),
  exposicao         text not null check (exposicao in ('com_nome', 'sem_identificar', 'so_victor')),
  status            text not null default 'enviado' check (status in ('enviado', 'agendado', 'depois', 'recusado', 'apresentado')),
  data_live         date,
  resposta          text check (length(resposta) <= 2000),
  criado_em         timestamptz not null default now(),
  decidido_por      uuid references public.perfis (id) on delete set null,
  decidido_em       timestamptz,
  check (status <> 'agendado' or data_live is not null)
);

create index casos_live_status_idx on public.casos_live (status, criado_em);
create unique index casos_live_um_em_analise on public.casos_live (membro_id) where status = 'enviado';
comment on table public.casos_live is 'Casos que os membros candidatam para a Live de quarta, com a decisão do admin.';

alter table public.casos_live enable row level security;
revoke all on public.casos_live from anon, authenticated;
grant select on public.casos_live to authenticated;
grant insert (membro_id, empreendimento_id, titulo, pedido, duvida, exposicao) on public.casos_live to authenticated;
grant update (status, data_live, resposta) on public.casos_live to authenticated;
grant delete on public.casos_live to authenticated;
grant select, insert, update, delete on public.casos_live to service_role;

create policy "casos da live: o membro vê os próprios; equipe/admin veem todos"
  on public.casos_live for select to authenticated
  using (membro_id = auth.uid() or public.eh_equipe_ou_admin());

create policy "casos da live: o membro candidata para si, com empreendimento de que participa"
  on public.casos_live for insert to authenticated
  with check (
    membro_id = auth.uid()
    and public.papel_de(auth.uid()) = 'membro'
    and (empreendimento_id is null or public.participa_do_empreendimento(empreendimento_id))
  );

create policy "casos da live: só o admin decide"
  on public.casos_live for update to authenticated
  using (public.eh_admin())
  with check (public.eh_admin());

create policy "casos da live: o membro desiste do pedido ainda em análise"
  on public.casos_live for delete to authenticated
  using (membro_id = auth.uid() and status = 'enviado');

create function public.casos_live_proteger()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'enviado';
    new.data_live := null;
    new.resposta := null;
    new.criado_em := now();
    new.decidido_por := null;
    new.decidido_em := null;
    return new;
  end if;
  if new.status is distinct from old.status or new.data_live is distinct from old.data_live
     or new.resposta is distinct from old.resposta then
    new.decidido_por := auth.uid();
    new.decidido_em := now();
  end if;
  return new;
end;
$$;

revoke all on function public.casos_live_proteger() from public, anon, authenticated;

create trigger casos_live_proteger
  before insert or update on public.casos_live
  for each row execute function public.casos_live_proteger();
