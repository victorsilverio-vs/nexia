-- Indicação de cliente para membros: qualquer membro com dossiê enviado pode receber
-- (antes, só quem tinha acordo comercial aceito). Parceiros continuam só os publicados no Hub.
-- Membro com acordo aceito segue podendo receber. A lista continua sem contato: só nome e tipo.

create or replace function public.pode_receber_indicacao(p_perfil uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.parceiros p where p.perfil_id = p_perfil and p.visivel)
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
  order by 2
$$;
