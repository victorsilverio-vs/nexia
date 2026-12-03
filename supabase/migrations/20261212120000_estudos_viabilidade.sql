-- Marco 8: estudos de viabilidade por empreendimento.
--
-- Regras:
--   * Quem participa do empreendimento (e equipe/admin) vê, cria e edita os estudos dele.
--   * Os números NÃO ficam no banco: guardamos só as premissas (dados) e o motor de cálculo refaz o resultado.
--   * Só o admin trava (congela) e destrava um estudo. Travado, ninguém altera nem apaga; dá para duplicar.
--   * Tipos: edifício agora; loteamento e hotel entram depois com o mesmo formato.

create type public.tipo_estudo as enum ('edificio', 'loteamento', 'hotel');

create table public.estudos_viabilidade (
  id                uuid primary key default gen_random_uuid(),
  empreendimento_id uuid not null references public.empreendimentos (id) on delete cascade,
  tipo              public.tipo_estudo not null,
  nome              text not null check (char_length(nome) between 1 and 200),
  dados             jsonb not null default '{}'::jsonb check (jsonb_typeof(dados) = 'object' and pg_column_size(dados) <= 200000),
  travado           boolean not null default false,
  travado_em        timestamptz,
  travado_por       uuid references public.perfis (id) on delete set null,
  criado_por        uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em         timestamptz not null default now(),
  atualizado_por    uuid references public.perfis (id) on delete set null,
  atualizado_em     timestamptz not null default now()
);

comment on table public.estudos_viabilidade is 'Premissas de um estudo de viabilidade. O resultado é sempre recalculado pelo motor, nunca guardado nem gerado por IA.';

create index estudos_viabilidade_empreendimento_idx on public.estudos_viabilidade (empreendimento_id, criado_em);

alter table public.estudos_viabilidade enable row level security;

revoke all on public.estudos_viabilidade from anon, authenticated;
grant select, delete on public.estudos_viabilidade to authenticated;
grant insert (empreendimento_id, tipo, nome, dados) on public.estudos_viabilidade to authenticated;
grant update (nome, dados, travado) on public.estudos_viabilidade to authenticated;
grant select, insert, update, delete on public.estudos_viabilidade to service_role;

create policy "estudos: participante ou equipe/admin leem"
  on public.estudos_viabilidade for select
  to authenticated
  using (public.participa_do_empreendimento(empreendimento_id) or public.eh_equipe_ou_admin());

create policy "estudos: participante ou equipe/admin criam"
  on public.estudos_viabilidade for insert
  to authenticated
  with check (public.participa_do_empreendimento(empreendimento_id) or public.eh_equipe_ou_admin());

-- Travado: só o admin mexe (para destravar). O gatilho abaixo detalha o que cada um pode mudar.
create policy "estudos: participante ou equipe/admin alteram os destravados; admin altera todos"
  on public.estudos_viabilidade for update
  to authenticated
  using (
    public.eh_admin()
    or (not travado and (public.participa_do_empreendimento(empreendimento_id) or public.eh_equipe_ou_admin()))
  )
  with check (public.participa_do_empreendimento(empreendimento_id) or public.eh_equipe_ou_admin());

create policy "estudos: participante ou equipe/admin apagam os destravados"
  on public.estudos_viabilidade for delete
  to authenticated
  using (not travado and (public.participa_do_empreendimento(empreendimento_id) or public.eh_equipe_ou_admin()));

create function public.estudos_viabilidade_proteger()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  servidor boolean := current_user in ('service_role', 'postgres', 'supabase_admin');
begin
  if tg_op = 'INSERT' then
    if not servidor then
      new.travado := false;
      new.travado_em := null;
      new.travado_por := null;
      new.criado_por := auth.uid();
    end if;
    new.atualizado_por := coalesce(new.atualizado_por, auth.uid());
    return new;
  end if;

  if new.empreendimento_id <> old.empreendimento_id or new.tipo <> old.tipo
     or new.criado_por is distinct from old.criado_por or new.criado_em <> old.criado_em then
    raise exception 'Empreendimento, tipo e autoria do estudo não mudam.';
  end if;

  if new.travado <> old.travado then
    if not (servidor or public.eh_admin()) then
      raise exception 'Só o admin trava ou destrava um estudo.';
    end if;
    new.travado_em := case when new.travado then now() else null end;
    new.travado_por := case when new.travado then auth.uid() else null end;
  elsif not servidor then
    new.travado_em := old.travado_em;
    new.travado_por := old.travado_por;
  end if;

  -- Travado (antes e depois): conteúdo congelado, inclusive para o admin. Para mudar, destrave antes.
  if old.travado and new.travado and (new.dados <> old.dados or new.nome <> old.nome) then
    raise exception 'Estudo travado: destrave antes de alterar.';
  end if;

  if new.dados <> old.dados or new.nome <> old.nome then
    new.atualizado_em := now();
    new.atualizado_por := auth.uid();
  else
    new.atualizado_em := old.atualizado_em;
    new.atualizado_por := old.atualizado_por;
  end if;
  return new;
end;
$$;

create trigger estudos_viabilidade_proteger
  before insert or update on public.estudos_viabilidade
  for each row execute function public.estudos_viabilidade_proteger();
