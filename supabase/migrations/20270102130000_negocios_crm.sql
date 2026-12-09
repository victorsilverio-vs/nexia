-- Negócios como CRM compartilhado (decisões do Victor, dez/2026).
--
--   * Um registro só: quem indicou, o prestador e a equipe veem o mesmo negócio e a mesma linha do tempo.
--   * Passos: novo → em contato → reunião marcada → proposta enviada → fechado (ou perdido, com motivo).
--     Depois de fechado: o prestador registra cada recebimento do cliente e paga a comissão por Pix.
--   * Ao fechar, o prestador informa valor, previsão de recebimento e se o serviço é cobrado por mensalidade.
--     A comissão inteira é paga sobre o valor total, em até 3 dias úteis do primeiro recebimento.
--     Serviço por mensalidade (advogado, contador): comissão sobre cada mensalidade recebida.
--   * Negociação diferenciada: o prestador propõe outro percentual com o motivo; o admin aceita ou recusa
--     (registrado em `aprovacoes`). Enquanto pendente, o Pix da comissão não é liberado.
--   * A VS também recebe indicações (serviços da VS Studio). Nelas a VS é a prestadora e paga 10% a quem
--     indicou, a cada pagamento recebido (Termo de Adesão 6.5). Parceiros também podem indicar para a VS.
--   * O Pix da comissão deixa de depender da conferência da equipe: libera quando o cliente pagou e não há
--     negociação diferenciada pendente. A conferência continua existindo e congela a taxa.
--   * Linha do tempo (`negocios_eventos`): cada passo com data, gravado pelo banco. Quem indicou não vê a
--     negociação de taxa, só o resultado.

-- A VS como prestadora -------------------------------------------------------------------------------

/** Perfil que representa a VS nos negócios: o admin mais antigo. */
create function public.perfil_vs()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.perfis where papel::text = 'admin' order by criado_em limit 1
$$;

revoke all on function public.perfil_vs() from public, anon;
grant execute on function public.perfil_vs() to authenticated, service_role;

create or replace function public.pode_receber_indicacao(p_perfil uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_perfil = public.perfil_vs()
      or exists (select 1 from public.parceiros p where p.perfil_id = p_perfil and p.visivel)
      or exists (
        select 1 from public.perfis pf
        where pf.id = p_perfil and pf.papel::text = 'membro'
          and (
            exists (select 1 from public.dossies d where d.membro_id = pf.id and d.status = 'enviado')
            or exists (select 1 from public.acordos_comerciais a where a.perfil_id = pf.id and a.status = 'aceito')
          )
      )
$$;

create or replace function public.prestadores_para_indicacao()
returns table (id uuid, nome text, tipo text)
language sql
stable
security definer
set search_path = ''
as $$
  select * from (
    select public.perfil_vs() as id, 'VS Desenvolvimento Imobiliário'::text as nome, 'vs'::text as tipo
     where public.perfil_vs() is not null and public.perfil_vs() <> auth.uid()
    union
    select p.perfil_id, coalesce(nullif(trim(p.nome_publico), ''), pf.nome, 'Parceiro'), 'parceiro'
      from public.parceiros p join public.perfis pf on pf.id = p.perfil_id
     where p.visivel and p.perfil_id <> auth.uid()
    union
    select pf.id, coalesce(nullif(trim(pf.nome), ''), 'Membro'), 'membro'
      from public.perfis pf
     where pf.papel::text = 'membro' and pf.id <> auth.uid()
       and (
         exists (select 1 from public.dossies d where d.membro_id = pf.id and d.status = 'enviado')
         or exists (select 1 from public.acordos_comerciais a where a.perfil_id = pf.id and a.status = 'aceito')
       )
  ) x
  order by (x.tipo <> 'vs'), x.nome
$$;

-- Campos novos ------------------------------------------------------------------------------------------

alter table public.negocios
  add column reuniao_em             date,
  add column previsao_recebimento   date,
  add column recorrente             boolean not null default false,
  add column percentual_proposto    numeric(5, 2) check (percentual_proposto >= 0 and percentual_proposto <= 100),
  add column motivo_proposta        text check (length(motivo_proposta) <= 1000),
  add column proposta_status        text check (proposta_status in ('pendente', 'aceita', 'recusada')),
  add column proposta_comentario    text check (length(proposta_comentario) <= 1000),
  add column proposta_decidida_em   timestamptz,
  add column proposta_decidida_por  uuid references public.perfis (id) on delete set null,
  add column visto_prestador_em     timestamptz,
  add constraint negocios_proposta_com_motivo
    check (percentual_proposto is null or length(trim(coalesce(motivo_proposta, ''))) > 0);

comment on column public.negocios.recorrente is 'Serviço cobrado por mensalidade: a comissão incide sobre cada mensalidade recebida.';
comment on column public.negocios.percentual_proposto is 'Negociação diferenciada: percentual que o prestador propõe; o admin aceita ou recusa.';
comment on column public.negocios.visto_prestador_em is 'Quando o prestador abriu a indicação pela primeira vez (some a marca de "novo").';

-- Negócios antigos já abertos pelo prestador não aparecem como novidade.
update public.negocios set visto_prestador_em = coalesce(atualizado_em, criado_em);

grant insert (reuniao_em, previsao_recebimento, recorrente) on public.negocios to authenticated;
grant update (reuniao_em, previsao_recebimento, recorrente, percentual_proposto, motivo_proposta) on public.negocios to authenticated;

-- Recebimentos do cliente -----------------------------------------------------------------------------

create table public.negocios_recebimentos (
  id            uuid primary key default gen_random_uuid(),
  negocio_id    uuid not null references public.negocios (id) on delete cascade,
  valor         numeric(14, 2) not null check (valor > 0),
  recebido_em   date not null,
  registrado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em     timestamptz not null default now()
);

create index negocios_recebimentos_negocio_idx on public.negocios_recebimentos (negocio_id, recebido_em);
comment on table public.negocios_recebimentos is 'Pagamentos do cliente ao prestador. Disparam o prazo da comissão (3 dias úteis).';

/** Quem vê um negócio: equipe/admin, o prestador, quem indicou e quem registrou. */
create function public.pode_ver_negocio(p_negocio uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.eh_equipe_ou_admin() or exists (
    select 1 from public.negocios n
     where n.id = p_negocio
       and (n.prestador_id = auth.uid() or n.indicador_id = auth.uid() or n.registrado_por = auth.uid())
  )
$$;

revoke all on function public.pode_ver_negocio(uuid) from public, anon;
grant execute on function public.pode_ver_negocio(uuid) to authenticated;

alter table public.negocios_recebimentos enable row level security;
revoke all on public.negocios_recebimentos from anon, authenticated;
grant select, delete on public.negocios_recebimentos to authenticated;
grant insert (negocio_id, valor, recebido_em) on public.negocios_recebimentos to authenticated;
grant select, insert, update, delete on public.negocios_recebimentos to service_role;

create policy "recebimentos: quem vê o negócio lê"
  on public.negocios_recebimentos for select to authenticated
  using (public.pode_ver_negocio(negocio_id));

create policy "recebimentos: o prestador registra em negócio fechado; equipe/admin sempre"
  on public.negocios_recebimentos for insert to authenticated
  with check (
    public.eh_equipe_ou_admin()
    or exists (
      select 1 from public.negocios n
       where n.id = negocio_id and n.prestador_id = auth.uid() and n.status = 'fechado' and n.conferido_em is null
    )
  );

create policy "recebimentos: o prestador apaga enquanto não conferido; equipe/admin sempre"
  on public.negocios_recebimentos for delete to authenticated
  using (
    public.eh_equipe_ou_admin()
    or exists (
      select 1 from public.negocios n where n.id = negocio_id and n.prestador_id = auth.uid() and n.conferido_em is null
    )
  );

create function public.negocios_recebimentos_proteger()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.criado_em := now();
  if current_user not in ('postgres', 'service_role', 'supabase_admin') then
    new.registrado_por := auth.uid();
  end if;
  if new.recebido_em > (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'data de recebimento no futuro' using errcode = '23514';
  end if;
  if not exists (select 1 from public.negocios n where n.id = new.negocio_id and n.status = 'fechado') then
    raise exception 'só negócio fechado recebe pagamento' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function public.negocios_recebimentos_proteger() from public, anon, authenticated;

create trigger negocios_recebimentos_proteger
  before insert on public.negocios_recebimentos
  for each row execute function public.negocios_recebimentos_proteger();

-- Regras de escrita e cálculo da taxa (substitui a versão anterior) -------------------------------------

create or replace function public.negocios_proteger()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  servidor boolean := current_user in ('postgres', 'service_role', 'supabase_admin');
  equipe boolean := servidor or public.eh_equipe_ou_admin();
  vs uuid := public.perfil_vs();
  recebeu boolean := false;
  t record;
begin
  new.atualizado_em := now();

  if tg_op = 'INSERT' then
    new.status_em := now();
    new.criado_em := now();
    new.proposta_status := null;
    new.proposta_comentario := null;
    new.proposta_decidida_em := null;
    new.proposta_decidida_por := null;
    -- Quem registra o que recebeu já viu; indicação feita por outra pessoa chega como novidade.
    new.visto_prestador_em := case when new.prestador_id = auth.uid() then now() else null end;
    if not equipe then
      new.registrado_por := auth.uid();
      new.indicado_em := (now() at time zone 'America/Sao_Paulo')::date;
      if new.percentual_manual is not null then
        raise exception 'só a equipe define percentual manual' using errcode = '42501';
      end if;
      -- Quem só indica não informa andamento nem valor: isso é do prestador.
      if new.indicador_id = auth.uid() and (new.status <> 'novo' or new.valor_fechado is not null or new.comprovante is not null
         or new.percentual_proposto is not null) then
        raise exception 'quem indica registra só a indicação; o andamento é do prestador' using errcode = '42501';
      end if;
    end if;
  else
    if new.criado_em is distinct from old.criado_em or new.registrado_por is distinct from old.registrado_por then
      raise exception 'dados de origem do negócio não mudam' using errcode = '42501';
    end if;
    recebeu := exists (select 1 from public.negocios_recebimentos r where r.negocio_id = new.id);
    if not equipe then
      if new.prestador_id is distinct from old.prestador_id or new.indicador_id is distinct from old.indicador_id
         or new.indicado_em is distinct from old.indicado_em then
        raise exception 'prestador, indicador e data da indicação só a equipe corrige' using errcode = '42501';
      end if;
      if new.percentual_manual is distinct from old.percentual_manual
         or new.conferido_em is distinct from old.conferido_em or new.conferido_por is distinct from old.conferido_por then
        raise exception 'só a equipe confere e ajusta a taxa' using errcode = '42501';
      end if;
      -- Depois do primeiro recebimento, valor, serviço e forma de cobrança só a equipe muda.
      if recebeu and (new.status is distinct from old.status or new.valor_fechado is distinct from old.valor_fechado
         or new.servico is distinct from old.servico or new.recorrente is distinct from old.recorrente
         or new.percentual_proposto is distinct from old.percentual_proposto) then
        raise exception 'o cliente já pagou: para mudar o fechamento, fale com a equipe' using errcode = '42501';
      end if;
      -- A decisão sobre a taxa diferenciada é do admin (função decidir_taxa_diferenciada).
      if new.proposta_status is distinct from old.proposta_status or new.proposta_comentario is distinct from old.proposta_comentario
         or new.proposta_decidida_em is distinct from old.proposta_decidida_em
         or new.proposta_decidida_por is distinct from old.proposta_decidida_por then
        raise exception 'a decisão sobre a taxa é do admin' using errcode = '42501';
      end if;
      if new.visto_prestador_em is distinct from old.visto_prestador_em then
        new.visto_prestador_em := old.visto_prestador_em;
      end if;
    end if;
    if new.status is distinct from old.status then
      new.status_em := now();
    end if;
    -- Nova proposta (ou proposta alterada) volta para a análise do admin.
    if new.percentual_proposto is distinct from old.percentual_proposto or new.motivo_proposta is distinct from old.motivo_proposta then
      if new.percentual_proposto is null then
        new.motivo_proposta := null;
        new.proposta_status := null;
      else
        new.proposta_status := 'pendente';
      end if;
      new.proposta_comentario := null;
      new.proposta_decidida_em := null;
      new.proposta_decidida_por := null;
    end if;
    if new.conferido_em is not null and old.conferido_em is null then
      new.conferido_por := auth.uid();
    elsif new.conferido_em is null then
      new.conferido_por := null;
    end if;
  end if;

  if new.indicador_id is not null and coalesce(public.papel_de(new.indicador_id), '') not in ('membro', 'parceiro', 'equipe', 'admin') then
    raise exception 'indicador inválido' using errcode = '23514';
  end if;
  if new.comprovante is not null and not starts_with(new.comprovante, new.prestador_id::text || '/') then
    raise exception 'comprovante fora da pasta do prestador' using errcode = '42501';
  end if;

  -- Taxa: calculada enquanto o negócio fechado não foi conferido; conferido, fica congelada.
  if new.status = 'fechado' then
    if tg_op = 'INSERT' or old.conferido_em is null or new.conferido_em is null then
      if new.prestador_id = vs then
        -- Indicação para a VS: a VS paga 10% a quem indicou (Termo de Adesão 6.5).
        new.acordo_id := null;
        new.percentual_taxa := coalesce(new.percentual_manual, 10);
        new.parte_indicador_pct :=
          case when new.indicador_id is not null and public.papel_de(new.indicador_id) in ('membro', 'parceiro') then 100 else 0 end;
      else
        select * into t from public.taxa_vigente(new.prestador_id, new.servico, new.indicado_em);
        new.acordo_id := t.acordo_id;
        new.percentual_taxa := coalesce(new.percentual_manual, t.percentual);
        new.parte_indicador_pct :=
          case when new.indicador_id is not null and public.papel_de(new.indicador_id) in ('membro', 'parceiro') then 50 else 0 end;
      end if;
    end if;
  else
    if new.conferido_em is not null and (tg_op = 'INSERT' or old.conferido_em is null) then
      raise exception 'só negócio fechado é conferido' using errcode = '23514';
    end if;
    new.percentual_taxa := null;
    new.parte_indicador_pct := null;
    new.acordo_id := null;
    new.conferido_em := null;
    new.conferido_por := null;
    new.percentual_proposto := null;
    new.motivo_proposta := null;
    new.proposta_status := null;
    new.proposta_comentario := null;
  end if;
  return new;
end;
$$;

-- Marca de "novo" ---------------------------------------------------------------------------------------

/** O prestador abriu a indicação: some a marca de novidade. */
create function public.marcar_negocio_visto(p_negocio uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.negocios set visto_prestador_em = now()
   where id = p_negocio and prestador_id = auth.uid() and visto_prestador_em is null
$$;

revoke all on function public.marcar_negocio_visto(uuid) from public, anon;
grant execute on function public.marcar_negocio_visto(uuid) to authenticated;

-- Negociação diferenciada: decisão do admin ----------------------------------------------------------------

create function public.decidir_taxa_diferenciada(p_negocio uuid, p_aceitar boolean, p_comentario text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  n record;
begin
  if not public.eh_admin() then
    raise exception 'só o admin decide a taxa diferenciada' using errcode = '42501';
  end if;
  select id, percentual_proposto, motivo_proposta, proposta_status, prestador_id, percentual_taxa
    into n from public.negocios where id = p_negocio;
  if n.id is null or n.proposta_status is distinct from 'pendente' then
    raise exception 'não há proposta pendente neste negócio' using errcode = '23514';
  end if;
  update public.negocios
     set proposta_status = case when p_aceitar then 'aceita' else 'recusada' end,
         proposta_comentario = nullif(trim(coalesce(p_comentario, '')), ''),
         proposta_decidida_em = now(),
         proposta_decidida_por = auth.uid(),
         percentual_manual = case when p_aceitar then n.percentual_proposto else percentual_manual end
   where id = p_negocio;
  insert into public.aprovacoes (objeto_tipo, objeto_id, sugestao_ia, decisao, resultado, decidido_por, decidido_em)
  values (
    'negocio_taxa', p_negocio,
    jsonb_build_object('origem', 'prestador', 'prestador_id', n.prestador_id, 'percentual_proposto', n.percentual_proposto,
                       'percentual_tabela', n.percentual_taxa, 'motivo', n.motivo_proposta),
    case when p_aceitar then 'publicado' else 'descartado' end,
    jsonb_build_object('aceita', p_aceitar, 'comentario', nullif(trim(coalesce(p_comentario, '')), '')),
    auth.uid(), now()
  );
end;
$$;

revoke all on function public.decidir_taxa_diferenciada(uuid, boolean, text) from public, anon;
grant execute on function public.decidir_taxa_diferenciada(uuid, boolean, text) to authenticated;

-- Pix da comissão: libera quando o cliente pagou e não há proposta pendente -----------------------------------

/** O prestador já pode pagar a comissão: negócio fechado, com recebimento do cliente e sem proposta pendente. */
create function public.negocio_liberado_para_pagar(p_negocio uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.negocios n
     where n.id = p_negocio and n.status = 'fechado' and n.percentual_taxa is not null
       and coalesce(n.proposta_status, '') <> 'pendente'
       and exists (select 1 from public.negocios_recebimentos r where r.negocio_id = n.id)
  )
$$;

revoke all on function public.negocio_liberado_para_pagar(uuid) from public, anon;
grant execute on function public.negocio_liberado_para_pagar(uuid) to authenticated;

drop policy "pagamentos: o prestador registra o Pix de negócio conferido" on public.negocios_pagamentos;

create policy "pagamentos: o prestador registra o Pix quando a comissão está liberada"
  on public.negocios_pagamentos for insert to authenticated
  with check (
    public.eh_equipe_ou_admin()
    or (
      public.negocio_liberado_para_pagar(negocio_id)
      and exists (select 1 from public.negocios n where n.id = negocio_id and n.prestador_id = auth.uid())
    )
  );

create or replace function public.pix_do_negocio(p_negocio uuid)
returns table (destino text, recebedor_id uuid, titular text, tipo text, chave text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  n record;
  vs uuid := public.recebedor_vs();
begin
  select prestador_id, indicador_id, parte_indicador_pct into n from public.negocios where id = p_negocio;
  if n is null then
    return;
  end if;
  if not public.eh_equipe_ou_admin()
     and not (n.prestador_id = auth.uid() and public.negocio_liberado_para_pagar(p_negocio)) then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  -- Quando a VS é a prestadora, ela não paga a si mesma.
  if n.prestador_id is distinct from public.perfil_vs() then
    return query
      select 'vs'::text, vs, c.titular, c.tipo, c.chave
        from (select 1) x left join public.chaves_pix c on c.perfil_id = vs;
  end if;
  if n.indicador_id is not null and coalesce(n.parte_indicador_pct, 0) > 0 then
    return query
      select 'indicador'::text, n.indicador_id, c.titular, c.tipo, c.chave
        from (select 1) x left join public.chaves_pix c on c.perfil_id = n.indicador_id;
  end if;
end;
$$;

-- Linha do tempo --------------------------------------------------------------------------------------------

create table public.negocios_eventos (
  id                 uuid primary key default gen_random_uuid(),
  negocio_id         uuid not null references public.negocios (id) on delete cascade,
  tipo               text not null,
  dados              jsonb not null default '{}'::jsonb,
  autor_id           uuid references public.perfis (id) on delete set null,
  visivel_indicador  boolean not null default true,
  em                 timestamptz not null default now()
);

create index negocios_eventos_negocio_idx on public.negocios_eventos (negocio_id, em);
comment on table public.negocios_eventos is 'Linha do tempo de cada negócio, gravada pelo banco. Quem indicou não vê a negociação de taxa.';

alter table public.negocios_eventos enable row level security;
revoke all on public.negocios_eventos from anon, authenticated;
grant select on public.negocios_eventos to authenticated;
grant select, insert, update, delete on public.negocios_eventos to service_role;

create policy "eventos: equipe e prestador leem tudo; quem indicou, o que é visível a ele"
  on public.negocios_eventos for select to authenticated
  using (
    public.eh_equipe_ou_admin()
    or exists (
      select 1 from public.negocios n
       where n.id = negocio_id
         and (n.prestador_id = auth.uid()
              or ((n.indicador_id = auth.uid() or n.registrado_por = auth.uid()) and visivel_indicador))
    )
  );

create function public.registrar_evento_negocio(p_negocio uuid, p_tipo text, p_dados jsonb, p_visivel boolean default true)
returns void
language sql
security definer
set search_path = ''
as $$
  -- Nada a registrar se o negócio está sendo apagado (exclusão em cascata).
  insert into public.negocios_eventos (negocio_id, tipo, dados, autor_id, visivel_indicador)
  select p_negocio, p_tipo, coalesce(p_dados, '{}'::jsonb), auth.uid(), p_visivel
   where exists (select 1 from public.negocios where id = p_negocio)
$$;

revoke all on function public.registrar_evento_negocio(uuid, text, jsonb, boolean) from public, anon, authenticated;

create function public.negocios_linha_do_tempo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.registrar_evento_negocio(new.id, 'registrado', jsonb_build_object('status', new.status));
    return new;
  end if;
  if new.status is distinct from old.status then
    perform public.registrar_evento_negocio(new.id, 'status', jsonb_build_object(
      'de', old.status, 'para', new.status, 'reuniao_em', new.reuniao_em, 'valor', new.valor_fechado,
      'previsao', new.previsao_recebimento, 'recorrente', new.recorrente, 'motivo', new.motivo_perda));
  elsif new.status = 'fechado' and (new.valor_fechado is distinct from old.valor_fechado
        or new.previsao_recebimento is distinct from old.previsao_recebimento or new.recorrente is distinct from old.recorrente) then
    perform public.registrar_evento_negocio(new.id, 'fechamento_ajustado', jsonb_build_object(
      'valor', new.valor_fechado, 'previsao', new.previsao_recebimento, 'recorrente', new.recorrente));
  elsif new.reuniao_em is distinct from old.reuniao_em and new.reuniao_em is not null then
    perform public.registrar_evento_negocio(new.id, 'reuniao', jsonb_build_object('reuniao_em', new.reuniao_em));
  end if;
  if new.proposta_status is distinct from old.proposta_status and new.proposta_status is not null then
    perform public.registrar_evento_negocio(new.id, 'proposta_' || new.proposta_status, jsonb_build_object(
      'percentual', new.percentual_proposto, 'motivo', new.motivo_proposta, 'comentario', new.proposta_comentario), false);
    if new.proposta_status in ('aceita', 'recusada') then
      perform public.registrar_evento_negocio(new.id, 'taxa_definida', '{}'::jsonb, true);
    end if;
  end if;
  if new.conferido_em is not null and old.conferido_em is null then
    perform public.registrar_evento_negocio(new.id, 'conferido', '{}'::jsonb);
  end if;
  return new;
end;
$$;

revoke all on function public.negocios_linha_do_tempo() from public, anon, authenticated;

create trigger negocios_linha_do_tempo
  after insert or update on public.negocios
  for each row execute function public.negocios_linha_do_tempo();

create function public.negocios_recebimentos_linha_do_tempo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.registrar_evento_negocio(new.negocio_id, 'recebimento',
      jsonb_build_object('valor', new.valor, 'recebido_em', new.recebido_em));
    return new;
  end if;
  perform public.registrar_evento_negocio(old.negocio_id, 'recebimento_removido',
    jsonb_build_object('valor', old.valor, 'recebido_em', old.recebido_em));
  return old;
end;
$$;

revoke all on function public.negocios_recebimentos_linha_do_tempo() from public, anon, authenticated;

create trigger negocios_recebimentos_linha_do_tempo
  after insert or delete on public.negocios_recebimentos
  for each row execute function public.negocios_recebimentos_linha_do_tempo();

create function public.negocios_pagamentos_linha_do_tempo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform public.registrar_evento_negocio(old.negocio_id, 'comissao_removida',
      jsonb_build_object('valor', old.valor, 'destino', old.destino));
    return old;
  end if;
  if tg_op = 'INSERT' then
    perform public.registrar_evento_negocio(new.negocio_id, 'comissao_paga',
      jsonb_build_object('valor', new.valor, 'destino', new.destino, 'pago_em', new.pago_em));
  elsif new.confirmado_em is not null and old.confirmado_em is null then
    perform public.registrar_evento_negocio(new.negocio_id, 'comissao_confirmada',
      jsonb_build_object('valor', new.valor, 'destino', new.destino));
  end if;
  return new;
end;
$$;

revoke all on function public.negocios_pagamentos_linha_do_tempo() from public, anon, authenticated;

create trigger negocios_pagamentos_linha_do_tempo
  after insert or update or delete on public.negocios_pagamentos
  for each row execute function public.negocios_pagamentos_linha_do_tempo();

-- Histórico dos negócios que já existiam: o registro e a situação atual.
insert into public.negocios_eventos (negocio_id, tipo, dados, autor_id, em)
select id, 'registrado', jsonb_build_object('status', 'novo'), registrado_por, criado_em from public.negocios;
insert into public.negocios_eventos (negocio_id, tipo, dados, autor_id, em)
select id, 'status', jsonb_build_object('de', 'novo', 'para', status, 'valor', valor_fechado, 'motivo', motivo_perda), null, status_em
  from public.negocios where status <> 'novo';

-- Quando a VS é a prestadora, não há parte da VS a pagar: só a de quem indicou.
create function public.negocios_pagamentos_sem_vs_para_vs()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.destino = 'vs' and exists (select 1 from public.negocios n where n.id = new.negocio_id and n.prestador_id = public.perfil_vs()) then
    raise exception 'neste negócio a VS é a prestadora: o Pix é só para quem indicou' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function public.negocios_pagamentos_sem_vs_para_vs() from public, anon, authenticated;

create trigger negocios_pagamentos_sem_vs_para_vs
  before insert on public.negocios_pagamentos
  for each row execute function public.negocios_pagamentos_sem_vs_para_vs();
