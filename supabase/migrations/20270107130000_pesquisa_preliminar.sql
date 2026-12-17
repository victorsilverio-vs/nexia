-- Pesquisa preliminar de mercado (decisão do Victor): a antiga "pesquisa de cidade" passa a se chamar pesquisa
-- preliminar e fica com o membro, fora da lista de empreendimentos. Por trás continua um empreendimento "em ideia"
-- (mesmo sigilo, RLS, IA e Mesa). Quando o empreendimento de verdade existir, o dono move a pesquisa para ele.

create or replace function public.criar_pesquisa_de_cidade(p_cidade text, p_uf text, p_bairro text, p_dados jsonb)
returns table (empreendimento_id uuid, estudo_id uuid)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  cidade text := left(trim(coalesce(p_cidade, '')), 120);
  uf text := upper(left(trim(coalesce(p_uf, '')), 2));
  bairro text := nullif(left(trim(coalesce(p_bairro, '')), 120), '');
  emp uuid;
  est uuid;
begin
  if eu is null or coalesce(public.papel_de(eu), '') <> 'membro' then
    raise exception 'Só membros abrem pesquisa preliminar.' using errcode = '42501';
  end if;
  if length(cidade) < 2 then
    raise exception 'Informe a cidade.';
  end if;
  if uf !~ '^[A-Z]{2}$' then
    raise exception 'Informe o estado.';
  end if;
  if (select count(*) from public.empreendimentos e join public.participacoes p on p.empreendimento_id = e.id
      where p.membro_id = eu and e.ideia) >= 10 then
    raise exception 'Você já tem 10 pesquisas preliminares abertas. Mova ou apague alguma antes.';
  end if;
  if jsonb_typeof(p_dados) <> 'object' or pg_column_size(p_dados) > 20000 then
    raise exception 'Dados inválidos.';
  end if;

  insert into public.empreendimentos (nome, cidade, uf, bairro, etapa_atual, ideia, origem_membro_id)
  values (left('Pesquisa preliminar · ' || cidade || '/' || uf, 200), cidade, uf, bairro, 1, true, eu)
  returning id into emp;
  insert into public.participacoes (membro_id, empreendimento_id, papel) values (eu, emp, 'titular');
  insert into public.estudos_mercado (empreendimento_id, nome, dados, criado_por)
  values (emp, left('Mercado · ' || cidade || '/' || uf, 200), p_dados, eu)
  returning id into est;
  return query select emp, est;
end;
$$;

update public.empreendimentos
   set nome = left('Pesquisa preliminar · ' || substr(nome, length('Pesquisa · ') + 1), 200)
 where ideia and nome like 'Pesquisa · %';

comment on column public.empreendimentos.ideia is
  'Pesquisa preliminar de mercado do membro, sem empreendimento definido. O dono move os estudos para um empreendimento.';

-- O estudo de mercado só troca de empreendimento pela função de mover.
create or replace function public.estudos_mercado_proteger()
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

  -- O empreendimento só muda quando a pesquisa preliminar é movida (mover_pesquisa_preliminar).
  if (new.empreendimento_id <> old.empreendimento_id and coalesce(current_setting('nexia.mover_pesquisa', true), '') <> 'on')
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

/**
 * Move os estudos de mercado de uma pesquisa preliminar para um empreendimento de verdade. Quem move é o dono
 * dos dois (ou a equipe). A pesquisa preliminar que fica vazia é apagada. Devolve quantos estudos foram movidos.
 */
create function public.mover_pesquisa_preliminar(p_origem uuid, p_destino uuid)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  equipe boolean := public.eh_equipe_ou_admin();
  movidos integer;
begin
  if auth.uid() is null then
    raise exception 'Entre na plataforma.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.empreendimentos where id = p_origem and ideia) then
    raise exception 'Pesquisa preliminar não encontrada.';
  end if;
  if not exists (select 1 from public.empreendimentos where id = p_destino and not ideia) then
    raise exception 'Escolha um empreendimento.';
  end if;
  if not equipe and not (public.eh_dono_do_empreendimento(p_origem) and public.eh_dono_do_empreendimento(p_destino)) then
    raise exception 'Só o dono da pesquisa e do empreendimento pode mover.' using errcode = '42501';
  end if;

  perform set_config('nexia.mover_pesquisa', 'on', true);
  update public.estudos_mercado set empreendimento_id = p_destino where empreendimento_id = p_origem;
  get diagnostics movidos = row_count;
  perform set_config('nexia.mover_pesquisa', '', true);
  -- Pendência aberta na Mesa (estudo enviado) acompanha o estudo.
  update public.pendencias set empreendimento_id = p_destino
   where empreendimento_id = p_origem and tipo = 'estudo_mercado' and status = 'aberta';

  if not exists (select 1 from public.estudos_mercado where empreendimento_id = p_origem)
     and not exists (select 1 from public.estudos_viabilidade where empreendimento_id = p_origem)
     and not exists (select 1 from public.business_plans where empreendimento_id = p_origem) then
    delete from public.empreendimentos where id = p_origem;
  end if;
  return movidos;
end;
$$;

revoke all on function public.mover_pesquisa_preliminar(uuid, uuid) from public, anon;
grant execute on function public.mover_pesquisa_preliminar(uuid, uuid) to authenticated;
