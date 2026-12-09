-- Negócios: o cliente pode ser um membro da NEXIA, e o registro é sempre de quem indica.
--
-- 1. Quem indica escolhe primeiro quem é o cliente: alguém de fora ou um membro. Membro indicado como
--    cliente aceita antes de o contato dele ir para o prestador; quando a VS (equipe/admin) indica, o contato vai direto.
-- 2. Membro e parceiro não registram mais "cliente que recebi": quem indica registra, o prestador recebe.
--    Assim o mesmo negócio não nasce duas vezes. Os registros antigos continuam valendo.

alter table public.negocios
  add column cliente_membro_id uuid references public.perfis (id) on delete set null,
  add column cliente_aceite text check (cliente_aceite in ('pendente', 'aceito', 'recusado')),
  add column cliente_aceite_em timestamptz,
  add constraint negocios_cliente_aceite_com_membro check ((cliente_membro_id is null) = (cliente_aceite is null));

comment on column public.negocios.cliente_membro_id is 'Cliente que é membro da NEXIA (null = cliente de fora).';
comment on column public.negocios.cliente_aceite is 'Aceite do membro-cliente para ser contatado: pendente, aceito ou recusado.';

create index negocios_cliente_membro_idx on public.negocios (cliente_membro_id) where cliente_membro_id is not null;

grant insert (cliente_membro_id) on public.negocios to authenticated;

-- Só quem indica registra (membro/parceiro); o prestador não registra mais o que recebeu.
drop policy "negocios: prestador registra o que recebeu, quem indica aponta um prestador, ou equipe/admin" on public.negocios;
create policy "negocios: quem indica aponta um prestador, ou equipe/admin"
  on public.negocios for insert to authenticated
  with check (
    public.eh_equipe_ou_admin()
    or (
      public.papel_atual()::text in ('membro', 'parceiro')
      and indicador_id = auth.uid()
      and public.pode_receber_indicacao(prestador_id)
    )
  );

-- Regras do membro-cliente -------------------------------------------------------------------------------

create function public.negocios_cliente_membro()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Roda como dono (precisa ler o contato do membro), então quem é a pessoa vem do login, não do papel do banco.
  -- Sem login = servidor. A resposta do próprio membro passa pela função responder_indicacao_como_cliente.
  equipe boolean := auth.uid() is null or public.eh_equipe_ou_admin()
    or coalesce(current_setting('nexia.resposta_cliente', true), '') = 'sim';
  p record;
begin
  if tg_op = 'INSERT' then
    if new.cliente_membro_id is null then
      new.cliente_aceite := null;
      new.cliente_aceite_em := null;
      return new;
    end if;
    if coalesce(public.papel_de(new.cliente_membro_id), '') <> 'membro' then
      raise exception 'o cliente indicado não é membro da NEXIA' using errcode = '23514';
    end if;
    if new.cliente_membro_id = new.prestador_id or new.cliente_membro_id = new.indicador_id then
      raise exception 'o cliente não pode ser quem indica nem quem atende' using errcode = '23514';
    end if;
    select nome, whatsapp, email into p from public.perfis where id = new.cliente_membro_id;
    new.cliente_nome := coalesce(nullif(trim(p.nome), ''), new.cliente_nome);
    if equipe then
      -- Indicação da VS: o contato vai direto.
      new.cliente_aceite := 'aceito';
      new.cliente_aceite_em := now();
      new.cliente_contato := coalesce(nullif(trim(p.whatsapp), ''), p.email);
    else
      -- Indicação de outro membro: o contato só vai depois do aceite.
      new.cliente_aceite := 'pendente';
      new.cliente_aceite_em := null;
      new.cliente_contato := null;
    end if;
    return new;
  end if;

  if not equipe then
    if new.cliente_membro_id is distinct from old.cliente_membro_id or new.cliente_aceite is distinct from old.cliente_aceite
       or new.cliente_aceite_em is distinct from old.cliente_aceite_em then
      raise exception 'o aceite é do próprio membro indicado' using errcode = '42501';
    end if;
    if old.cliente_aceite = 'pendente' and (new.status is distinct from old.status
       or new.cliente_contato is distinct from old.cliente_contato) then
      raise exception 'aguarde o membro indicado aceitar o contato' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger negocios_cliente_membro
  before insert or update on public.negocios
  for each row execute function public.negocios_cliente_membro();

-- O membro indicado responde: aceita (o contato vai para o prestador) ou recusa (o negócio fica perdido).
create function public.responder_indicacao_como_cliente(p_negocio uuid, p_aceitar boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  n record;
  p record;
begin
  select id, cliente_membro_id, cliente_aceite into n from public.negocios where id = p_negocio for update;
  if n.id is null or n.cliente_membro_id is distinct from auth.uid() then
    raise exception 'indicação não encontrada' using errcode = '42501';
  end if;
  if n.cliente_aceite <> 'pendente' then
    raise exception 'você já respondeu a esta indicação' using errcode = '23514';
  end if;
  perform set_config('nexia.resposta_cliente', 'sim', true);
  if p_aceitar then
    select whatsapp, email into p from public.perfis where id = auth.uid();
    update public.negocios
       set cliente_aceite = 'aceito', cliente_aceite_em = now(),
           cliente_contato = coalesce(nullif(trim(p.whatsapp), ''), p.email)
     where id = p_negocio;
  else
    update public.negocios
       set cliente_aceite = 'recusado', cliente_aceite_em = now(),
           status = 'perdido', motivo_perda = 'O membro indicado preferiu não ser contatado agora.'
     where id = p_negocio;
  end if;
  perform set_config('nexia.resposta_cliente', '', true);
  perform public.registrar_evento_negocio(p_negocio, case when p_aceitar then 'cliente_aceitou' else 'cliente_recusou' end, '{}'::jsonb);
end;
$$;

revoke all on function public.responder_indicacao_como_cliente(uuid, boolean) from public, anon;
grant execute on function public.responder_indicacao_como_cliente(uuid, boolean) to authenticated;

-- O membro indicado vê só o essencial das indicações em que ele é o cliente (nada de valores ou comissão).
create function public.indicacoes_como_cliente()
returns table (
  id uuid,
  servico text,
  indicado_em date,
  aceite text,
  indicador text,
  prestador text
)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id, n.servico, n.indicado_em, n.cliente_aceite,
         coalesce(nullif(trim(pi.nome), ''), 'Equipe NEXIA'),
         case when n.prestador_id = public.perfil_vs() then 'VS Desenvolvimento Imobiliário'
              else coalesce(nullif(trim(pa.nome_publico), ''), nullif(trim(pp.nome), ''), 'Prestador') end
    from public.negocios n
    left join public.perfis pi on pi.id = n.indicador_id
    left join public.perfis pp on pp.id = n.prestador_id
    left join public.parceiros pa on pa.perfil_id = n.prestador_id
   where n.cliente_membro_id = auth.uid()
   order by n.criado_em desc
   limit 50
$$;

revoke all on function public.indicacoes_como_cliente() from public, anon;
grant execute on function public.indicacoes_como_cliente() to authenticated;
