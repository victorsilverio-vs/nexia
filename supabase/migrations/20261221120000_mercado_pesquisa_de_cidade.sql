-- Estudo de mercado: pesquisa de cidade e liberação na etapa 1 (decisões do Victor).
--
--   * O membro pode pesquisar o mercado de uma cidade antes de ter empreendimento cadastrado. A plataforma cria
--     por trás um "empreendimento em ideia" (só cidade), na etapa 1, com o membro como titular. Valem as mesmas
--     regras de sigilo, RLS e Mesa. Depois a equipe transforma em empreendimento de verdade (ou apaga).
--   * O estudo de mercado passa a abrir já na etapa 1 (Oportunidades e terrenos): pesquisar a cidade ajuda a
--     escolher o terreno. Viabilidade e business plan não mudam.

alter table public.empreendimentos add column ideia boolean not null default false;

comment on column public.empreendimentos.ideia is
  'Pesquisa de cidade aberta pelo membro, sem empreendimento definido. A equipe desmarca quando vira empreendimento.';

create or replace function public.membro_pode_usar(p_empreendimento uuid, p_ferramenta text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.participa_do_empreendimento(p_empreendimento)
    and exists (
      select 1 from public.empreendimentos e
      where e.id = p_empreendimento
        and case p_ferramenta
          when 'mercado' then coalesce(e.etapa_atual, 0) >= 1
          when 'viabilidade' then coalesce(e.etapa_atual, 0) >= 3
          when 'business_plan' then coalesce(e.etapa_atual, 0) >= 3 and e.business_plan_liberado
          else false
        end
    )
$$;

/**
 * Membro abre uma pesquisa de cidade: cria o empreendimento em ideia (etapa 1), a participação como titular
 * e o estudo de mercado já no caminho "descobrir". Limite de 10 pesquisas em ideia por membro.
 */
create function public.criar_pesquisa_de_cidade(p_cidade text, p_uf text, p_bairro text, p_dados jsonb)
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
    raise exception 'Só membros abrem pesquisa de cidade.' using errcode = '42501';
  end if;
  if length(cidade) < 2 then
    raise exception 'Informe a cidade.';
  end if;
  if uf !~ '^[A-Z]{2}$' then
    raise exception 'Informe o estado.';
  end if;
  if (select count(*) from public.empreendimentos e join public.participacoes p on p.empreendimento_id = e.id
      where p.membro_id = eu and e.ideia) >= 10 then
    raise exception 'Você já tem 10 pesquisas de cidade abertas. Fale com a equipe para organizar.';
  end if;
  if jsonb_typeof(p_dados) <> 'object' or pg_column_size(p_dados) > 20000 then
    raise exception 'Dados inválidos.';
  end if;

  insert into public.empreendimentos (nome, cidade, uf, bairro, etapa_atual, ideia, origem_membro_id)
  values (left('Pesquisa · ' || cidade || '/' || uf, 200), cidade, uf, bairro, 1, true, eu)
  returning id into emp;
  insert into public.participacoes (membro_id, empreendimento_id, papel) values (eu, emp, 'titular');
  insert into public.estudos_mercado (empreendimento_id, nome, dados, criado_por)
  values (emp, left('Mercado · ' || cidade || '/' || uf, 200), p_dados, eu)
  returning id into est;
  return query select emp, est;
end;
$$;

revoke all on function public.criar_pesquisa_de_cidade(text, text, text, jsonb) from public, anon;
grant execute on function public.criar_pesquisa_de_cidade(text, text, text, jsonb) to authenticated;
