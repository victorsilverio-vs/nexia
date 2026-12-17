-- Estudo de mercado sem a Mesa (decisão do Victor): o próprio membro conclui o estudo, que sai marcado como
-- elaborado por ele com apoio da IA, sem validação da VS. Concluído ('aprovado' no banco) fica congelado e
-- alimenta a viabilidade e o business plan; quem edita pode reabrir. Os envios abertos voltam para elaboração
-- e as pendências da Mesa são encerradas.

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
      raise exception 'Estudo de mercado concluído não muda: reabra para editar.';
    end if;

    if new.status <> old.status then
      if new.status = 'aprovado' and old.status in ('em_elaboracao', 'devolvido') then
        -- Quem edita conclui o estudo: data e autor ficam carimbados.
        new.decidido_em := now();
        new.decidido_por := auth.uid();
      elsif new.status = 'em_elaboracao' and old.status = 'aprovado' then
        -- Quem edita reabre o estudo concluído.
        new.decidido_em := null;
        new.decidido_por := null;
      elsif new.status = 'em_elaboracao' and old.status in ('enviado', 'devolvido') and admin then
        null;
      else
        raise exception 'O estudo de mercado não passa mais pela Mesa: quem edita conclui ou reabre.';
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

drop policy if exists "estudos de mercado: em elaboração ou devolvido quem usa altera; admin altera todos" on public.estudos_mercado;

create policy "estudos de mercado: quem edita altera"
  on public.estudos_mercado for update
  to authenticated
  using (public.eh_equipe_ou_admin() or public.membro_pode_editar(empreendimento_id, 'mercado'))
  with check (public.eh_equipe_ou_admin() or public.membro_pode_editar(empreendimento_id, 'mercado'));

update public.pendencias
   set status = 'resolvida', resposta = 'O estudo de mercado não passa mais pela Mesa: o membro conclui.', resolvida_em = now()
 where tipo = 'estudo_mercado' and status = 'aberta';

update public.estudos_mercado set status = 'em_elaboracao' where status in ('enviado', 'devolvido');
