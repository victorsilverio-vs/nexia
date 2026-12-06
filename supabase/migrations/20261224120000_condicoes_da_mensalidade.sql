-- Condições da mensalidade (decisão do Victor): o admin lança na ficha de membro ou parceiro, com motivo.
--
--   * desconto: X% nas mensalidades que vencem nos meses escolhidos; depois volta ao normal sozinho;
--   * isenção: nenhuma cobrança nos meses escolhidos (a rotina apaga a cobrança do mês no Asaas);
--   * começar a cobrança: para quem está sem mensalidade (parceiro permuta ou isento), a rotina cria a
--     mensalidade no Asaas 10 dias antes do 1º vencimento, com o valor combinado, e avisa a pessoa.
--   * Somam com o desconto por indicação, até zerar. Nada vira crédito nem dinheiro.
--   * Só o admin lança e cancela. A equipe vê. A pessoa recebe por e-mail o combinado (sem o motivo,
--     que é anotação interna). Cada condição guarda quem lançou e quando.

alter table public.assinaturas
  add column mensal_cheia numeric(12, 2) check (mensal_cheia >= 5);

comment on column public.assinaturas.mensal_cheia is 'Mensalidade cheia combinada (antes dos descontos). Nula = R$ 497.';

create table public.condicoes_mensalidade (
  id             bigint generated always as identity primary key,
  perfil_id      uuid not null references public.perfis (id) on delete cascade,
  tipo           text not null check (tipo in ('desconto', 'isencao', 'inicio_cobranca')),
  percentual     numeric(5, 2),
  valor          numeric(12, 2),
  desde          date not null,
  ate            date,
  motivo         text not null check (length(trim(motivo)) between 3 and 500),
  criado_por     uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em      timestamptz not null default now(),
  cancelada_em   timestamptz,
  cancelada_por  uuid references public.perfis (id) on delete set null,
  tentada_em     timestamptz,
  aplicada_em    timestamptz,
  erro           text check (length(erro) <= 300),
  check (
    (tipo = 'desconto' and percentual > 0 and percentual < 100 and valor is null and ate is not null)
    or (tipo = 'isencao' and percentual is null and valor is null and ate is not null)
    or (tipo = 'inicio_cobranca' and percentual is null and valor >= 5 and ate is null)
  ),
  check (ate is null or (extract(day from desde) = 1 and ate >= desde and ate <= desde + interval '24 months'))
);

create index condicoes_mensalidade_perfil_idx on public.condicoes_mensalidade (perfil_id, criado_em);
comment on table public.condicoes_mensalidade is 'Descontos, isenções e início de cobrança da mensalidade lançados pelo admin, com motivo.';

alter table public.condicoes_mensalidade enable row level security;
revoke all on public.condicoes_mensalidade from anon, authenticated;
grant select on public.condicoes_mensalidade to authenticated;
grant insert (perfil_id, tipo, percentual, valor, desde, ate, motivo) on public.condicoes_mensalidade to authenticated;
grant update (cancelada_em) on public.condicoes_mensalidade to authenticated;
grant select, insert, update, delete on public.condicoes_mensalidade to service_role;

create policy "condicoes da mensalidade: equipe/admin veem"
  on public.condicoes_mensalidade for select to authenticated
  using (public.eh_equipe_ou_admin());

create policy "condicoes da mensalidade: só o admin lança"
  on public.condicoes_mensalidade for insert to authenticated
  with check (public.eh_admin());

create policy "condicoes da mensalidade: só o admin cancela"
  on public.condicoes_mensalidade for update to authenticated
  using (public.eh_admin())
  with check (public.eh_admin());

create function public.condicoes_mensalidade_proteger()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  servidor boolean := current_user in ('postgres', 'service_role', 'supabase_admin');
begin
  if tg_op = 'INSERT' then
    if coalesce(public.papel_de(new.perfil_id), '') not in ('membro', 'parceiro') then
      raise exception 'Condição de mensalidade é para membro ou parceiro.' using errcode = '23514';
    end if;
    if not servidor then
      new.criado_por := auth.uid();
      new.criado_em := now();
      new.cancelada_em := null;
      new.cancelada_por := null;
      new.tentada_em := null;
      new.aplicada_em := null;
      new.erro := null;
      if new.tipo = 'inicio_cobranca' and new.desde <= (now() at time zone 'America/Sao_Paulo')::date then
        raise exception 'O 1º vencimento precisa ser depois de hoje.' using errcode = '23514';
      end if;
    end if;
    return new;
  end if;

  if new.perfil_id is distinct from old.perfil_id or new.tipo is distinct from old.tipo
     or new.percentual is distinct from old.percentual or new.valor is distinct from old.valor
     or new.desde is distinct from old.desde or new.ate is distinct from old.ate or new.motivo is distinct from old.motivo
     or new.criado_por is distinct from old.criado_por or new.criado_em is distinct from old.criado_em then
    raise exception 'A condição lançada não muda: cancele e lance outra.' using errcode = '42501';
  end if;
  if not servidor then
    if old.cancelada_em is not null or new.cancelada_em is null then
      raise exception 'Só dá para cancelar a condição.' using errcode = '42501';
    end if;
    if old.aplicada_em is not null then
      raise exception 'A mensalidade já foi criada no Asaas: cancele por lá, se for o caso.' using errcode = '42501';
    end if;
    new.cancelada_em := now();
    new.cancelada_por := auth.uid();
    new.tentada_em := old.tentada_em;
    new.aplicada_em := old.aplicada_em;
    new.erro := old.erro;
  end if;
  return new;
end;
$$;

revoke all on function public.condicoes_mensalidade_proteger() from public, anon, authenticated;

create trigger condicoes_mensalidade_proteger
  before insert or update on public.condicoes_mensalidade
  for each row execute function public.condicoes_mensalidade_proteger();

-- Permuta e isento passam a contar para o desconto de quem indicou quando começam a pagar mensalidade.
create or replace function public.indicacao_conta(p_indicado uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.assinaturas a
    join public.perfis p on p.id = a.membro_id
    where a.membro_id = p_indicado
      and a.status = 'ativa'
      and (a.origem not in ('Parceiro permuta', 'Parceiro isento') or a.asaas_assinatura_id is not null)
      and (p.papel <> 'parceiro' or exists (select 1 from public.parceiros x where x.perfil_id = p.id and x.visivel))
  )
$$;
