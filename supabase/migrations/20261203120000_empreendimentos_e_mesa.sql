-- Marco 3 e Mesa do Victor: empreendimentos, participações (N:N) e pendências com delegação.
--
-- Regras:
--   * Membro vê só os empreendimentos de que participa, e quem mais participa deles.
--   * Só equipe/admin (ou o servidor) criam e alteram empreendimentos e participações.
--     O membro pede mudanças por solicitação, que vira pendência na Mesa.
--   * Pendências: o admin vê todas e pode delegar a alguém da equipe. A equipe vê e resolve só as delegadas a ela.
--     O membro cria solicitações para si e acompanha o andamento delas.

-- Empreendimentos ----------------------------------------------------------------

create table public.empreendimentos (
  id               uuid primary key default gen_random_uuid(),
  nome             text not null,
  cidade           text,
  uf               text,
  bairro           text,
  area_terreno     numeric(14, 2),
  tipologias       text[] not null default '{}',
  situacao_terreno text,
  etapa_atual      smallint check (etapa_atual between 1 and 7),
  origem_membro_id uuid references public.perfis (id) on delete set null,
  origem_item_id   text,
  criado_em        timestamptz not null default now(),
  atualizado_em    timestamptz not null default now(),
  unique (origem_membro_id, origem_item_id)
);

comment on table public.empreendimentos is 'Projeto imobiliário. Nasce do dossiê; um empreendimento pode ter vários membros.';
comment on column public.empreendimentos.origem_item_id is 'Id do item do dossiê que originou o empreendimento (evita duplicar ao reenviar).';

create type public.papel_participacao as enum ('titular', 'socio', 'parceiro_projeto');

create table public.participacoes (
  membro_id         uuid not null references public.perfis (id) on delete cascade,
  empreendimento_id uuid not null references public.empreendimentos (id) on delete cascade,
  papel             public.papel_participacao not null default 'titular',
  percentual        numeric(5, 2) check (percentual is null or (percentual >= 0 and percentual <= 100)),
  criado_em         timestamptz not null default now(),
  primary key (membro_id, empreendimento_id)
);

create index participacoes_empreendimento_idx on public.participacoes (empreendimento_id);

-- Participa deste empreendimento? (security definer: usada dentro das políticas, sem recursão)
create function public.participa_do_empreendimento(p_empreendimento uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.participacoes p
    where p.empreendimento_id = p_empreendimento and p.membro_id = auth.uid()
  )
$$;

revoke all on function public.participa_do_empreendimento(uuid) from public, anon;
grant execute on function public.participa_do_empreendimento(uuid) to authenticated;

alter table public.empreendimentos enable row level security;
alter table public.participacoes enable row level security;

revoke all on public.empreendimentos from anon, authenticated;
revoke all on public.participacoes from anon, authenticated;
grant select, insert, update, delete on public.empreendimentos to authenticated;
grant select, insert, update, delete on public.participacoes to authenticated;
grant select, insert, update, delete on public.empreendimentos to service_role;
grant select, insert, update, delete on public.participacoes to service_role;

create policy "empreendimentos: participante ou equipe/admin leem"
  on public.empreendimentos for select
  to authenticated
  using (public.participa_do_empreendimento(id) or public.eh_equipe_ou_admin());

create policy "empreendimentos: equipe/admin criam"
  on public.empreendimentos for insert
  to authenticated
  with check (public.eh_equipe_ou_admin());

create policy "empreendimentos: equipe/admin alteram"
  on public.empreendimentos for update
  to authenticated
  using (public.eh_equipe_ou_admin())
  with check (public.eh_equipe_ou_admin());

create policy "empreendimentos: equipe/admin apagam"
  on public.empreendimentos for delete
  to authenticated
  using (public.eh_equipe_ou_admin());

create policy "participacoes: quem participa do mesmo empreendimento ou equipe/admin leem"
  on public.participacoes for select
  to authenticated
  using (public.participa_do_empreendimento(empreendimento_id) or public.eh_equipe_ou_admin());

create policy "participacoes: equipe/admin criam"
  on public.participacoes for insert
  to authenticated
  with check (public.eh_equipe_ou_admin());

create policy "participacoes: equipe/admin alteram"
  on public.participacoes for update
  to authenticated
  using (public.eh_equipe_ou_admin())
  with check (public.eh_equipe_ou_admin());

create policy "participacoes: equipe/admin apagam"
  on public.participacoes for delete
  to authenticated
  using (public.eh_equipe_ou_admin());

create function public.empreendimentos_carimbar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;

create trigger empreendimentos_carimbar
  before update on public.empreendimentos
  for each row execute function public.empreendimentos_carimbar();

-- Pendências (Mesa do Victor) ------------------------------------------------------

create type public.tipo_pendencia as enum ('dossie_enviado', 'solicitacao', 'planejamento');
create type public.status_pendencia as enum ('aberta', 'resolvida', 'recusada');

create table public.pendencias (
  id                uuid primary key default gen_random_uuid(),
  tipo              public.tipo_pendencia not null,
  membro_id         uuid references public.perfis (id) on delete cascade,
  empreendimento_id uuid references public.empreendimentos (id) on delete set null,
  titulo            text not null,
  detalhes          jsonb not null default '{}'::jsonb,
  status            public.status_pendencia not null default 'aberta',
  atribuida_a       uuid references public.perfis (id) on delete set null,
  criada_por        uuid references public.perfis (id) on delete set null default auth.uid(),
  criada_em         timestamptz not null default now(),
  resposta          text,
  resolvida_por     uuid references public.perfis (id) on delete set null,
  resolvida_em      timestamptz
);

create index pendencias_abertas_idx on public.pendencias (status, criada_em desc);
create index pendencias_atribuidas_idx on public.pendencias (atribuida_a) where status = 'aberta';
create index pendencias_membro_idx on public.pendencias (membro_id);

comment on table public.pendencias is 'Fila da Mesa do Victor. atribuida_a nulo = com o admin; preenchido = delegada a alguém da equipe.';

alter table public.pendencias enable row level security;
revoke all on public.pendencias from anon, authenticated;
grant select on public.pendencias to authenticated;
grant insert (tipo, membro_id, empreendimento_id, titulo, detalhes) on public.pendencias to authenticated;
grant update (status, atribuida_a, resposta, resolvida_por, resolvida_em) on public.pendencias to authenticated;
grant select, insert, update, delete on public.pendencias to service_role;

create policy "pendencias: admin vê todas; equipe vê as delegadas a ela; membro vê as próprias solicitações"
  on public.pendencias for select
  to authenticated
  using (
    public.eh_admin()
    or (public.eh_equipe_ou_admin() and atribuida_a = auth.uid())
    or (tipo = 'solicitacao' and membro_id = auth.uid())
  );

create policy "pendencias: membro cria solicitação para si"
  on public.pendencias for insert
  to authenticated
  with check (
    tipo = 'solicitacao' and membro_id = auth.uid() and criada_por = auth.uid()
  );

create policy "pendencias: admin altera todas; equipe só as delegadas a ela"
  on public.pendencias for update
  to authenticated
  using (public.eh_admin() or (public.eh_equipe_ou_admin() and atribuida_a = auth.uid()))
  with check (public.eh_admin() or public.eh_equipe_ou_admin());

-- Só o admin delega (muda atribuida_a); quem resolve fica registrado.
create function public.pendencias_proteger()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin') then
    return new;
  end if;
  if new.atribuida_a is distinct from old.atribuida_a and not public.eh_admin() then
    raise exception 'só o admin delega pendências' using errcode = '42501';
  end if;
  if new.status is distinct from old.status then
    if new.status = 'aberta' then
      new.resolvida_por := null;
      new.resolvida_em := null;
    else
      new.resolvida_por := auth.uid();
      new.resolvida_em := now();
    end if;
  end if;
  return new;
end;
$$;

create trigger pendencias_proteger
  before update on public.pendencias
  for each row execute function public.pendencias_proteger();

-- Quem participa de um empreendimento, com nome: o membro não lê perfis de outros membros,
-- mas precisa ver os sócios do próprio empreendimento. Só devolve algo para participante ou equipe/admin.
create function public.participantes_do_empreendimento(p_empreendimento uuid)
returns table (membro_id uuid, nome text, papel public.papel_participacao, percentual numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select p.membro_id, pf.nome, p.papel, p.percentual
  from public.participacoes p
  join public.perfis pf on pf.id = p.membro_id
  where p.empreendimento_id = p_empreendimento
    and (public.participa_do_empreendimento(p_empreendimento) or public.eh_equipe_ou_admin())
  order by p.papel, pf.nome
$$;

revoke all on function public.participantes_do_empreendimento(uuid) from public, anon;
grant execute on function public.participantes_do_empreendimento(uuid) to authenticated;
