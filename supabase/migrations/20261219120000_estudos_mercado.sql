-- Estudo de mercado do empreendimento (etapa 2: demanda, oferta, preço e forma de pagamento).
--
-- Regras (decisão do Victor):
--   * O membro monta o estudo a partir da etapa 2 (public.membro_pode_usar 'mercado'). Equipe e admin sempre.
--   * Números (R$/m², médias, medianas, velocidade de vendas) saem do cálculo da plataforma, nunca da IA.
--     Aqui fica só o que a pessoa pesquisou e concluiu.
--   * O Victor aprova a conclusão: o estudo é enviado, cai na Mesa do Victor, e só o admin aprova ou devolve
--     com parecer. Aprovado, ninguém mexe (o admin pode reabrir). Só estudo aprovado alimenta viabilidade e
--     business plan.
--   * Quem participa ou a equipe editam enquanto o estudo está em elaboração ou devolvido. Enviado, só o admin
--     ajusta antes de decidir.

create type public.status_estudo_mercado as enum ('em_elaboracao', 'enviado', 'devolvido', 'aprovado');

-- Novo tipo de pendência na Mesa. (Não é usado nesta migração: o valor só vale depois do commit.)
alter type public.tipo_pendencia add value if not exists 'estudo_mercado';

create table public.estudos_mercado (
  id                uuid primary key default gen_random_uuid(),
  empreendimento_id uuid not null references public.empreendimentos (id) on delete cascade,
  nome              text not null check (char_length(nome) between 1 and 200),
  dados             jsonb not null default '{}'::jsonb check (jsonb_typeof(dados) = 'object' and pg_column_size(dados) <= 400000),
  status            public.status_estudo_mercado not null default 'em_elaboracao',
  enviado_em        timestamptz,
  enviado_por       uuid references public.perfis (id) on delete set null,
  decidido_em       timestamptz,
  decidido_por      uuid references public.perfis (id) on delete set null,
  parecer           text check (char_length(parecer) <= 4000),
  criado_por        uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em         timestamptz not null default now(),
  atualizado_por    uuid references public.perfis (id) on delete set null,
  atualizado_em     timestamptz not null default now()
);

comment on table public.estudos_mercado is 'Estudo de mercado do empreendimento: pesquisa e conclusão. O admin aprova antes de valer.';
comment on column public.estudos_mercado.parecer is 'Comentário do admin ao aprovar ou devolver (o membro vê).';

create index estudos_mercado_empreendimento_idx on public.estudos_mercado (empreendimento_id, criado_em);

alter table public.estudos_mercado enable row level security;

revoke all on public.estudos_mercado from anon, authenticated;
grant select, delete on public.estudos_mercado to authenticated;
grant insert (empreendimento_id, nome, dados) on public.estudos_mercado to authenticated;
grant update (nome, dados, status, parecer) on public.estudos_mercado to authenticated;
grant select, insert, update, delete on public.estudos_mercado to service_role;

create policy "estudos de mercado: membro na etapa 2+ ou equipe/admin leem"
  on public.estudos_mercado for select
  to authenticated
  using (public.membro_pode_usar(empreendimento_id, 'mercado') or public.eh_equipe_ou_admin());

create policy "estudos de mercado: membro na etapa 2+ ou equipe/admin criam"
  on public.estudos_mercado for insert
  to authenticated
  with check (public.membro_pode_usar(empreendimento_id, 'mercado') or public.eh_equipe_ou_admin());

create policy "estudos de mercado: em elaboração ou devolvido quem usa altera; admin altera todos"
  on public.estudos_mercado for update
  to authenticated
  using (
    public.eh_admin()
    or (status in ('em_elaboracao', 'devolvido')
        and (public.membro_pode_usar(empreendimento_id, 'mercado') or public.eh_equipe_ou_admin()))
  )
  with check (public.membro_pode_usar(empreendimento_id, 'mercado') or public.eh_equipe_ou_admin());

create policy "estudos de mercado: em elaboração ou devolvido quem usa apaga; admin apaga os não aprovados"
  on public.estudos_mercado for delete
  to authenticated
  using (
    (public.eh_admin() and status <> 'aprovado')
    or (status in ('em_elaboracao', 'devolvido')
        and (public.membro_pode_usar(empreendimento_id, 'mercado') or public.eh_equipe_ou_admin()))
  );

-- Regras de mudança: quem envia, quem decide, o que congela --------------------------------------

create function public.estudos_mercado_proteger()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  servidor boolean := current_user in ('service_role', 'postgres', 'supabase_admin');
  admin boolean := false;
begin
  if not servidor then
    admin := public.eh_admin();
  end if;
  if tg_op = 'INSERT' then
    if not servidor then
      new.status := 'em_elaboracao';
      new.enviado_em := null;
      new.enviado_por := null;
      new.decidido_em := null;
      new.decidido_por := null;
      new.parecer := null;
      new.criado_por := auth.uid();
    end if;
    new.atualizado_em := now();
    new.atualizado_por := auth.uid();
    return new;
  end if;

  if new.empreendimento_id <> old.empreendimento_id
     or new.criado_por is distinct from old.criado_por or new.criado_em <> old.criado_em then
    raise exception 'Empreendimento e autoria do estudo de mercado não mudam.';
  end if;

  if not servidor then
    -- Datas e autores de envio e decisão são carimbados aqui, nunca informados.
    new.enviado_em := old.enviado_em;
    new.enviado_por := old.enviado_por;
    new.decidido_em := old.decidido_em;
    new.decidido_por := old.decidido_por;

    if new.parecer is distinct from old.parecer and not admin then
      raise exception 'Só o admin escreve o parecer.';
    end if;

    if old.status = 'aprovado' and new.status = 'aprovado' and (new.dados <> old.dados or new.nome <> old.nome) then
      raise exception 'Estudo de mercado aprovado não muda. O admin pode reabrir.';
    end if;

    if new.status <> old.status then
      if new.status = 'enviado' and old.status in ('em_elaboracao', 'devolvido') then
        new.enviado_em := now();
        new.enviado_por := auth.uid();
      elsif new.status in ('aprovado', 'devolvido') and old.status <> 'aprovado' and admin then
        if new.status = 'devolvido' and coalesce(trim(new.parecer), '') = '' then
          raise exception 'Para devolver, escreva o parecer: o que precisa ser ajustado.';
        end if;
        new.decidido_em := now();
        new.decidido_por := auth.uid();
      elsif new.status = 'em_elaboracao' and old.status in ('enviado', 'aprovado') and admin then
        -- Admin reabre (aprovado) ou devolve o envio sem decidir.
        null;
      else
        raise exception 'Só o admin aprova, devolve ou reabre o estudo de mercado.';
      end if;
    end if;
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

create trigger estudos_mercado_proteger
  before insert or update on public.estudos_mercado
  for each row execute function public.estudos_mercado_proteger();

-- Mesa do Victor: enviar abre pendência; decidir (ou apagar) fecha ----------------------------------

create function public.estudos_mercado_mesa()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  quem uuid := auth.uid();
  linha public.estudos_mercado := case when tg_op = 'DELETE' then old else new end;
begin
  if tg_op = 'UPDATE' and new.status = 'enviado' and old.status <> 'enviado' then
    insert into public.pendencias (tipo, membro_id, empreendimento_id, titulo, detalhes, criada_por)
    values (
      'estudo_mercado',
      case when public.papel_de(quem) = 'membro' then quem else null end,
      new.empreendimento_id,
      left('Estudo de mercado para aprovar: ' || new.nome, 300),
      jsonb_build_object('estudo_mercado_id', new.id),
      quem
    );
    return new;
  end if;

  if tg_op = 'DELETE' or (old.status = 'enviado' and new.status <> 'enviado') then
    update public.pendencias p
       set status = case when tg_op = 'UPDATE' and new.status = 'devolvido' then 'recusada'::public.status_pendencia
                         else 'resolvida'::public.status_pendencia end,
           resposta = case when tg_op = 'DELETE' then 'Estudo apagado.'
                           when new.status = 'aprovado' then coalesce(nullif(trim(new.parecer), ''), 'Estudo aprovado.')
                           when new.status = 'devolvido' then new.parecer
                           else 'Envio desfeito pelo admin.' end,
           resolvida_por = quem,
           resolvida_em = now()
     where p.status = 'aberta'
       and p.detalhes ->> 'estudo_mercado_id' = linha.id::text;
  end if;
  return linha;
end;
$$;

revoke all on function public.estudos_mercado_mesa() from public, anon, authenticated;

create trigger estudos_mercado_mesa
  after update or delete on public.estudos_mercado
  for each row execute function public.estudos_mercado_mesa();
