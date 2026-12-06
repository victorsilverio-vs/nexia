-- Desconto por indicação de assinantes (decisão do Victor; substitui a comissão de 10% sobre mensalidades).
--
--   * Quem indica (membro ou parceiro) ganha 10% de desconto na própria mensalidade por pessoa indicada que
--     está pagando: assinatura ativa e em dia; parceiro indicado só conta depois de aprovado (publicado no Hub);
--     permuta não conta. Os descontos se somam, sem teto, até zerar. Não vira crédito nem dinheiro.
--   * Quem foi indicado ganha 20% nas 3 mensalidades seguintes à entrada (soma com promoção de lançamento:
--     quem entrou pelo lançamento tem os 20% nas 3 primeiras mensalidades depois dos 3 meses).
--   * A plataforma sabe quem indicou por dois caminhos: o link pessoal (indicacoes_pendentes, por e-mail,
--     ligado quando a pessoa paga) ou a equipe registrando na ficha.
--   * Valores calculados aqui e no servidor; o servidor ajusta a assinatura no Asaas.

-- Código do link pessoal --------------------------------------------------------------------------

create table public.codigos_indicacao (
  perfil_id uuid primary key references public.perfis (id) on delete cascade,
  codigo    text not null unique check (codigo ~ '^[a-z0-9]{8}$'),
  criado_em timestamptz not null default now()
);

comment on table public.codigos_indicacao is 'Código do link pessoal de indicação (app.nexiavs.com.br/indicacao/<codigo>).';

alter table public.codigos_indicacao enable row level security;
revoke all on public.codigos_indicacao from anon, authenticated;
grant select on public.codigos_indicacao to authenticated;
grant select, insert, update, delete on public.codigos_indicacao to service_role;

create policy "codigos de indicacao: o dono e a equipe/admin leem"
  on public.codigos_indicacao for select to authenticated
  using (perfil_id = auth.uid() or public.eh_equipe_ou_admin());

/** Código do link pessoal de quem está logado (membro ou parceiro). Cria na primeira vez. */
create function public.meu_codigo_indicacao()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  c text;
  alfabeto constant text := 'abcdefghjkmnpqrstuvwxyz23456789';
begin
  if eu is null or coalesce(public.papel_de(eu), '') not in ('membro', 'parceiro') then
    raise exception 'Só membros e parceiros têm link de indicação.' using errcode = '42501';
  end if;
  select codigo into c from public.codigos_indicacao where perfil_id = eu;
  if c is not null then
    return c;
  end if;
  loop
    c := '';
    for i in 1..8 loop
      c := c || substr(alfabeto, 1 + floor(random() * length(alfabeto))::int, 1);
    end loop;
    begin
      insert into public.codigos_indicacao (perfil_id, codigo) values (eu, c);
      return c;
    exception when unique_violation then
      -- Outra aba criou o código do mesmo perfil, ou o código já existe: tenta de novo.
      select codigo into c from public.codigos_indicacao where perfil_id = eu;
      if c is not null then
        return c;
      end if;
    end;
  end loop;
end;
$$;

revoke all on function public.meu_codigo_indicacao() from public, anon;
grant execute on function public.meu_codigo_indicacao() to authenticated;

-- Quem indicou quem --------------------------------------------------------------------------------

create table public.indicacoes_assinatura (
  indicado_id   uuid primary key references public.perfis (id) on delete cascade,
  indicador_id  uuid not null references public.perfis (id) on delete cascade,
  origem        text not null default 'equipe' check (origem in ('link', 'equipe')),
  registrado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  registrado_em timestamptz not null default now(),
  check (indicado_id <> indicador_id)
);

comment on table public.indicacoes_assinatura is 'Quem indicou cada assinante (no máximo um). Base do desconto por indicação.';

create index indicacoes_assinatura_indicador_idx on public.indicacoes_assinatura (indicador_id);

alter table public.indicacoes_assinatura enable row level security;
revoke all on public.indicacoes_assinatura from anon, authenticated;
grant select, delete on public.indicacoes_assinatura to authenticated;
grant insert (indicado_id, indicador_id) on public.indicacoes_assinatura to authenticated;
grant select, insert, update, delete on public.indicacoes_assinatura to service_role;

create policy "indicacoes de assinatura: equipe/admin leem; quem indicou vê as suas"
  on public.indicacoes_assinatura for select to authenticated
  using (public.eh_equipe_ou_admin() or indicador_id = auth.uid());

create policy "indicacoes de assinatura: equipe/admin registram"
  on public.indicacoes_assinatura for insert to authenticated
  with check (public.eh_equipe_ou_admin());

create policy "indicacoes de assinatura: equipe/admin desfazem"
  on public.indicacoes_assinatura for delete to authenticated
  using (public.eh_equipe_ou_admin());

create function public.indicacoes_assinatura_proteger()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user not in ('service_role', 'postgres', 'supabase_admin') then
    new.origem := 'equipe';
    new.registrado_por := auth.uid();
    new.registrado_em := now();
  end if;
  if coalesce(public.papel_de(new.indicador_id), '') not in ('membro', 'parceiro')
     or coalesce(public.papel_de(new.indicado_id), '') not in ('membro', 'parceiro') then
    raise exception 'Indicação de assinatura é entre membros e parceiros.';
  end if;
  return new;
end;
$$;

create trigger indicacoes_assinatura_proteger
  before insert on public.indicacoes_assinatura
  for each row execute function public.indicacoes_assinatura_proteger();

-- E-mails que chegaram pelo link pessoal, antes de pagar (só o servidor lê e escreve) ---------------

create table public.indicacoes_pendentes (
  email        text primary key check (email = lower(trim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 200),
  nome         text check (length(nome) <= 120),
  indicador_id uuid not null references public.perfis (id) on delete cascade,
  criado_em    timestamptz not null default now(),
  usado_em     timestamptz,
  perfil_id    uuid references public.perfis (id) on delete set null
);

comment on table public.indicacoes_pendentes is 'Quem abriu o link pessoal de indicação e informou o e-mail. Ligado à conta quando a pessoa paga.';

alter table public.indicacoes_pendentes enable row level security;
revoke all on public.indicacoes_pendentes from anon, authenticated;
grant select, insert, update, delete on public.indicacoes_pendentes to service_role;

-- Desconto na assinatura -----------------------------------------------------------------------------

alter table public.assinaturas
  add column desconto_amigo_restante smallint not null default 0 check (desconto_amigo_restante between 0 and 3),
  add column desconto_amigo_concedido_em timestamptz,
  add column valor_mensal numeric(12, 2),
  add column valor_atualizado_em timestamptz,
  add column desconto_erro text check (length(desconto_erro) <= 300);

-- Aviso do Asaas guarda a assinatura recorrente da cobrança (para reprocessar sem perder o vínculo).
alter table public.pagamentos_eventos add column assinatura_id text check (length(assinatura_id) <= 100);

comment on column public.assinaturas.desconto_amigo_restante is 'Mensalidades que ainda saem com os 20% de quem foi indicado.';
comment on column public.assinaturas.valor_mensal is 'Valor da mensalidade hoje no Asaas, com os descontos de indicação (nulo = ainda não ajustado).';

/** A pessoa indicada conta para o desconto de quem indicou? Assinatura ativa e em dia; parceiro só aprovado; permuta não. */
create function public.indicacao_conta(p_indicado uuid)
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
      and a.origem <> 'Parceiro permuta'
      and (p.papel <> 'parceiro' or exists (select 1 from public.parceiros x where x.perfil_id = p.id and x.visivel))
  )
$$;

revoke all on function public.indicacao_conta(uuid) from public, anon;
grant execute on function public.indicacao_conta(uuid) to service_role;

/** Minhas indicações: primeiro nome, se é parceiro e se está contando para o meu desconto. */
create function public.minhas_indicacoes()
returns table (nome text, parceiro boolean, contando boolean, desde timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select split_part(coalesce(nullif(trim(p.nome), ''), 'Pessoa indicada'), ' ', 1),
         p.papel = 'parceiro',
         public.indicacao_conta(i.indicado_id),
         i.registrado_em
  from public.indicacoes_assinatura i
  join public.perfis p on p.id = i.indicado_id
  where i.indicador_id = auth.uid()
  order by i.registrado_em
$$;

revoke all on function public.minhas_indicacoes() from public, anon;
grant execute on function public.minhas_indicacoes() to authenticated;

/** Para a rotina diária: amigos pagando de cada assinante (só o servidor). */
create function public.amigos_pagando()
returns table (membro_id uuid, amigos integer)
language sql
stable
security definer
set search_path = ''
as $$
  select i.indicador_id, count(*) filter (where public.indicacao_conta(i.indicado_id))::int
  from public.indicacoes_assinatura i
  group by i.indicador_id
$$;

revoke all on function public.amigos_pagando() from public, anon, authenticated;
grant execute on function public.amigos_pagando() to service_role;

/** Meu desconto hoje (tela "Indique e ganhe"): amigos pagando, mensalidades com os 20% e valor vigente no Asaas. */
create function public.meu_desconto_indicacao()
returns table (amigos integer, restante smallint, valor_mensal numeric, ciclo text)
language sql
stable
security definer
set search_path = ''
as $$
  select (select count(*) filter (where public.indicacao_conta(i.indicado_id))::int
            from public.indicacoes_assinatura i where i.indicador_id = auth.uid()),
         a.desconto_amigo_restante,
         a.valor_mensal,
         a.ciclo::text
  from (select auth.uid() as eu) e
  left join lateral (
    select * from public.assinaturas x where x.membro_id = e.eu and x.status <> 'cancelada' order by x.criado_em desc limit 1
  ) a on true
  where e.eu is not null
$$;

revoke all on function public.meu_desconto_indicacao() from public, anon;
grant execute on function public.meu_desconto_indicacao() to authenticated;
