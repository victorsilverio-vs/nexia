-- Pauta do Conselho da Cúpula.
--
--   * O admin leva um empreendimento ao Conselho com um resumo escrito por ele (o Termo de Adesão autoriza,
--     segundo o Victor). A Cúpula vê só leitura, só os campos escolhidos aqui, enquanto o item está na pauta.
--   * Depois do Conselho o admin marca como analisado (com parecer) e o item sai da vista da Cúpula.
--   * Fica registrado quem da Cúpula abriu a pauta (função registrar_acesso_conselho).
--   * A Cúpula NÃO ganha acesso à tabela empreendimentos: lê pela função pauta_do_conselho(), que devolve
--     só o essencial (sem dossiê, documentos ou contatos).

create table public.conselho_pauta (
  id                uuid primary key default gen_random_uuid(),
  empreendimento_id uuid not null references public.empreendimentos (id) on delete cascade,
  resumo            text not null default '' check (length(resumo) <= 6000),
  data_conselho     date,
  incluido_por      uuid references public.perfis (id) on delete set null default auth.uid(),
  incluido_em       timestamptz not null default now(),
  analisado_em      timestamptz,
  parecer           text check (length(parecer) <= 6000)
);

create unique index conselho_pauta_aberta on public.conselho_pauta (empreendimento_id) where analisado_em is null;
comment on table public.conselho_pauta is 'Empreendimentos levados ao Conselho da Cúpula. A Cúpula lê pela função pauta_do_conselho().';

alter table public.conselho_pauta enable row level security;
revoke all on public.conselho_pauta from anon, authenticated;
grant select, insert, update, delete on public.conselho_pauta to authenticated;
grant select, insert, update, delete on public.conselho_pauta to service_role;

create policy "conselho_pauta: equipe e admin leem"
  on public.conselho_pauta for select to authenticated using (public.eh_equipe_ou_admin());
create policy "conselho_pauta: admin inclui"
  on public.conselho_pauta for insert to authenticated with check (public.eh_admin());
create policy "conselho_pauta: admin altera"
  on public.conselho_pauta for update to authenticated using (public.eh_admin()) with check (public.eh_admin());
create policy "conselho_pauta: admin retira"
  on public.conselho_pauta for delete to authenticated using (public.eh_admin());

create table public.conselho_acessos (
  pauta_id  uuid not null references public.conselho_pauta (id) on delete cascade,
  perfil_id uuid not null references public.perfis (id) on delete cascade,
  visto_em  timestamptz not null default now(),
  primary key (pauta_id, perfil_id)
);

comment on table public.conselho_acessos is 'Quem abriu cada item da pauta do Conselho (primeira vez).';

alter table public.conselho_acessos enable row level security;
revoke all on public.conselho_acessos from anon, authenticated;
grant select on public.conselho_acessos to authenticated;
grant select, insert, update, delete on public.conselho_acessos to service_role;

create policy "conselho_acessos: equipe e admin leem"
  on public.conselho_acessos for select to authenticated using (public.eh_equipe_ou_admin());

-- Quem abre a pauta registra o acesso aos itens abertos (só o próprio, só se pode ver a pauta).
create function public.registrar_acesso_conselho()
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.conselho_acessos (pauta_id, perfil_id)
  select p.id, auth.uid()
  from public.conselho_pauta p
  where p.analisado_em is null
    and auth.uid() is not null
    and (public.eh_cupula() or public.eh_equipe_ou_admin())
  on conflict (pauta_id, perfil_id) do nothing;
$$;

revoke all on function public.registrar_acesso_conselho() from public, anon;
grant execute on function public.registrar_acesso_conselho() to authenticated;

-- O que a Cúpula vê de cada item em pauta (só leitura, só o essencial).
create function public.pauta_do_conselho()
returns table (
  id uuid,
  nome text,
  apresentado_por text,
  cidade text,
  uf text,
  bairro text,
  area_terreno numeric,
  tipologias text[],
  situacao_terreno text,
  etapa_atual smallint,
  resumo text,
  data_conselho date,
  incluido_em timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, e.nome,
         (select pf.nome from public.participacoes pa join public.perfis pf on pf.id = pa.membro_id
           where pa.empreendimento_id = e.id and pa.papel = 'titular' order by pf.nome limit 1),
         e.cidade, e.uf, e.bairro, e.area_terreno, e.tipologias, e.situacao_terreno, e.etapa_atual,
         p.resumo, p.data_conselho, p.incluido_em
  from public.conselho_pauta p
  join public.empreendimentos e on e.id = p.empreendimento_id
  where p.analisado_em is null
    and (public.eh_cupula() or public.eh_equipe_ou_admin())
  order by p.data_conselho nulls last, p.incluido_em;
$$;

revoke all on function public.pauta_do_conselho() from public, anon;
grant execute on function public.pauta_do_conselho() to authenticated;
