-- Membro indicado como cliente: quem aceita agora é quem vai atender (decisão do Victor, depois do Board).
--
-- 1. Quem indica registra. Quem atende recebe e aceita ou recusa; o membro indicado ainda não é avisado.
-- 2. Recusou: o negócio fica perdido e o membro indicado nunca fica sabendo.
-- 3. Aceitou: o contato do membro vai direto para quem atende, e o membro indicado recebe o aviso e acompanha
--    os passos (contato, reunião, proposta, fechamento), sem valores nem comissão.
-- A coluna cliente_aceite continua, agora com o aceite de quem atende. Indicações que já estavam pendentes
-- passam a esperar quem atende.

create or replace function public.negocios_cliente_membro()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Roda como dono (precisa ler o contato do membro), então quem é a pessoa vem do login, não do papel do banco.
  -- Sem login = servidor. A resposta de quem atende passa pela função responder_indicacao_prestador.
  equipe boolean := auth.uid() is null or public.eh_equipe_ou_admin()
    or coalesce(current_setting('nexia.resposta_prestador', true), '') = 'sim';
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
      -- Indicação de outro membro: quem atende aceita antes; até lá, sem contato.
      new.cliente_aceite := 'pendente';
      new.cliente_aceite_em := null;
      new.cliente_contato := null;
    end if;
    return new;
  end if;

  if not equipe then
    if new.cliente_membro_id is distinct from old.cliente_membro_id or new.cliente_aceite is distinct from old.cliente_aceite
       or new.cliente_aceite_em is distinct from old.cliente_aceite_em then
      raise exception 'o aceite da indicação é de quem atende, pela plataforma' using errcode = '42501';
    end if;
    if old.cliente_aceite = 'pendente' and (new.status is distinct from old.status
       or new.cliente_contato is distinct from old.cliente_contato) then
      raise exception 'aceite a indicação antes de avançar' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop function public.responder_indicacao_como_cliente(uuid, boolean);

/** Quem atende (ou o admin, quando quem atende é a VS) aceita a indicação de um membro ou recusa. */
create function public.responder_indicacao_prestador(p_negocio uuid, p_aceitar boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  n record;
  p record;
begin
  select id, prestador_id, cliente_membro_id, cliente_aceite into n from public.negocios where id = p_negocio for update;
  if n.id is null or n.cliente_membro_id is null
     or not (n.prestador_id = auth.uid() or (n.prestador_id = public.perfil_vs() and public.eh_admin())) then
    raise exception 'indicação não encontrada' using errcode = '42501';
  end if;
  if n.cliente_aceite <> 'pendente' then
    raise exception 'esta indicação já foi respondida' using errcode = '23514';
  end if;
  perform set_config('nexia.resposta_prestador', 'sim', true);
  if p_aceitar then
    select whatsapp, email into p from public.perfis where id = n.cliente_membro_id;
    update public.negocios
       set cliente_aceite = 'aceito', cliente_aceite_em = now(),
           cliente_contato = coalesce(nullif(trim(p.whatsapp), ''), p.email)
     where id = p_negocio;
  else
    update public.negocios
       set cliente_aceite = 'recusado', cliente_aceite_em = now(),
           status = 'perdido', motivo_perda = 'Quem atende não aceitou a indicação.'
     where id = p_negocio;
  end if;
  perform set_config('nexia.resposta_prestador', '', true);
  perform public.registrar_evento_negocio(p_negocio, case when p_aceitar then 'prestador_aceitou' else 'prestador_recusou' end, '{}'::jsonb);
end;
$$;

revoke all on function public.responder_indicacao_prestador(uuid, boolean) from public, anon;
grant execute on function public.responder_indicacao_prestador(uuid, boolean) to authenticated;

-- O membro indicado só vê a indicação depois que quem atende aceita (nada de valores ou comissão).
drop function public.indicacoes_como_cliente();

create function public.indicacoes_como_cliente()
returns table (
  id uuid,
  servico text,
  indicado_em date,
  aceite text,
  indicador text,
  prestador text,
  status text,
  aceito_em timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id, n.servico, n.indicado_em, n.cliente_aceite,
         coalesce(nullif(trim(pi.nome), ''), 'Equipe NEXIA'),
         case when n.prestador_id = public.perfil_vs() then 'VS Desenvolvimento Imobiliário'
              else coalesce(nullif(trim(pa.nome_publico), ''), nullif(trim(pp.nome), ''), 'Prestador') end,
         n.status::text,
         n.cliente_aceite_em
    from public.negocios n
    left join public.perfis pi on pi.id = n.indicador_id
    left join public.perfis pp on pp.id = n.prestador_id
    left join public.parceiros pa on pa.perfil_id = n.prestador_id
   where n.cliente_membro_id = auth.uid() and n.cliente_aceite = 'aceito'
   order by n.criado_em desc
   limit 50
$$;

revoke all on function public.indicacoes_como_cliente() from public, anon;
grant execute on function public.indicacoes_como_cliente() to authenticated;

/**
 * Passos do negócio que o membro indicado acompanha: só a mudança de passo e a data (e a data da reunião).
 * Sem valores, previsão, motivo de perda nem nada de comissão.
 */
create function public.andamento_como_cliente()
returns table (negocio_id uuid, em timestamptz, passo text, reuniao_em date)
language sql
stable
security definer
set search_path = ''
as $$
  select e.negocio_id, e.em, e.dados ->> 'para', nullif(e.dados ->> 'reuniao_em', '')::date
    from public.negocios_eventos e
    join public.negocios n on n.id = e.negocio_id
   where n.cliente_membro_id = auth.uid() and n.cliente_aceite = 'aceito'
     and e.tipo = 'status' and e.em >= n.cliente_aceite_em
   order by e.em
$$;

revoke all on function public.andamento_como_cliente() from public, anon;
grant execute on function public.andamento_como_cliente() to authenticated;
