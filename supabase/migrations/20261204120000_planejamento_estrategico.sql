-- Planejamento estratégico: um por membro.
--
-- Regras (CLAUDE.md):
--   * A IA sugere, Victor aprova, só então o membro vê. O rascunho (planejamentos) é invisível ao membro.
--     O membro lê só as versões publicadas (planejamentos_versoes), que ninguém altera depois.
--   * Toda sugestão da IA e a decisão do admin ficam em aprovacoes.
--   * Números da trajetória saem do código (premissas), nunca da IA.
--   * Só o admin edita e publica. A equipe lê.

create type public.status_ia as enum ('sem_ia', 'gerando', 'pronto', 'erro');

create table public.planejamentos (
  id               uuid primary key default gen_random_uuid(),
  membro_id        uuid not null unique references public.perfis (id) on delete cascade,
  conteudo         jsonb not null default '{}'::jsonb,
  premissas        jsonb not null default '{}'::jsonb,
  ia_status        public.status_ia not null default 'sem_ia',
  ia_erro          text,
  ia_iniciada_em   timestamptz,
  versao_publicada integer not null default 0,
  usar_como_exemplo boolean not null default false,
  criado_em        timestamptz not null default now(),
  atualizado_em    timestamptz not null default now(),
  atualizado_por   uuid references public.perfis (id) on delete set null
);

comment on table public.planejamentos is 'Rascunho de trabalho do planejamento estratégico (nunca visível ao membro).';
comment on column public.planejamentos.usar_como_exemplo is 'Admin marca planos bons para a IA usar como referência nos próximos rascunhos.';

create table public.planejamentos_versoes (
  id              uuid primary key default gen_random_uuid(),
  planejamento_id uuid not null references public.planejamentos (id) on delete cascade,
  membro_id       uuid not null references public.perfis (id) on delete cascade,
  versao          integer not null,
  conteudo        jsonb not null,
  premissas       jsonb not null,
  publicado_por   uuid references public.perfis (id) on delete set null default auth.uid(),
  publicado_em    timestamptz not null default now(),
  unique (planejamento_id, versao)
);

create index planejamentos_versoes_membro_idx on public.planejamentos_versoes (membro_id, versao desc);
comment on table public.planejamentos_versoes is 'Versões publicadas. Imutáveis. É o que o membro lê.';

create table public.aprovacoes (
  id           uuid primary key default gen_random_uuid(),
  objeto_tipo  text not null,
  objeto_id    uuid not null,
  sugestao_ia  jsonb not null,
  decisao      text check (decisao in ('publicado', 'descartado')),
  resultado    jsonb,
  decidido_por uuid references public.perfis (id) on delete set null,
  decidido_em  timestamptz,
  criado_em    timestamptz not null default now()
);

create index aprovacoes_objeto_idx on public.aprovacoes (objeto_tipo, objeto_id, criado_em desc);
comment on table public.aprovacoes is 'Toda sugestão da IA e o que o admin decidiu (base para calibrar a IA).';

create table public.configuracoes (
  chave          text primary key,
  valor          text not null default '',
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid references public.perfis (id) on delete set null
);

comment on table public.configuracoes is 'Ajustes do admin, como as orientações do Victor para a IA.';

alter table public.planejamentos enable row level security;
alter table public.planejamentos_versoes enable row level security;
alter table public.aprovacoes enable row level security;
alter table public.configuracoes enable row level security;

revoke all on public.planejamentos, public.planejamentos_versoes, public.aprovacoes, public.configuracoes from anon, authenticated;
grant select, insert, update on public.planejamentos to authenticated;
grant select, insert on public.planejamentos_versoes to authenticated;
grant select, insert, update on public.aprovacoes to authenticated;
grant select, insert, update on public.configuracoes to authenticated;
grant select, insert, update, delete on public.planejamentos, public.planejamentos_versoes, public.aprovacoes, public.configuracoes to service_role;

create policy "planejamentos: equipe/admin leem"
  on public.planejamentos for select to authenticated
  using (public.eh_equipe_ou_admin());
create policy "planejamentos: admin cria"
  on public.planejamentos for insert to authenticated
  with check (public.eh_admin());
create policy "planejamentos: admin altera"
  on public.planejamentos for update to authenticated
  using (public.eh_admin()) with check (public.eh_admin());

create policy "versoes: o próprio membro, equipe e admin leem"
  on public.planejamentos_versoes for select to authenticated
  using (membro_id = auth.uid() or public.eh_equipe_ou_admin());
create policy "versoes: só o admin publica"
  on public.planejamentos_versoes for insert to authenticated
  with check (public.eh_admin() and publicado_por = auth.uid());

create policy "aprovacoes: só o admin"
  on public.aprovacoes for select to authenticated using (public.eh_admin());
create policy "aprovacoes: admin registra"
  on public.aprovacoes for insert to authenticated with check (public.eh_admin());
create policy "aprovacoes: admin decide"
  on public.aprovacoes for update to authenticated using (public.eh_admin()) with check (public.eh_admin());

create policy "configuracoes: só o admin lê"
  on public.configuracoes for select to authenticated using (public.eh_admin());
create policy "configuracoes: admin cria"
  on public.configuracoes for insert to authenticated with check (public.eh_admin());
create policy "configuracoes: admin altera"
  on public.configuracoes for update to authenticated using (public.eh_admin()) with check (public.eh_admin());

create function public.planejamentos_carimbar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  if current_user not in ('postgres', 'service_role', 'supabase_admin') then
    new.atualizado_por := auth.uid();
  end if;
  return new;
end;
$$;

create trigger planejamentos_carimbar
  before update on public.planejamentos
  for each row execute function public.planejamentos_carimbar();
