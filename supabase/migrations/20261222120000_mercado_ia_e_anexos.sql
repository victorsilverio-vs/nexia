-- Estudo de mercado: anexos (estudo contratado, imagens e projeto) e tarefas da IA (decisões do Victor).
--
--   * O membro sobe o estudo contratado (Prospecta e similares) e a IA lê o arquivo e propõe o preenchimento,
--     com a fonte. O membro confere antes de usar.
--   * A IA pesquisa na internet lançamentos concorrentes. Entram no estudo como "a conferir", com o link da
--     fonte; só entram no cálculo depois que o membro confirma.
--   * A IA roda em segundo plano: a tarefa fica registrada aqui e a tela acompanha. O resultado não entra
--     sozinho no estudo; o membro traz para o estudo (e revisa) com um clique. Toda sugestão vai para aprovacoes.

-- Quem lê e quem escreve nos arquivos de um estudo -------------------------------------------------

create function public.estudo_mercado_acesso(p_estudo text, p_escrever boolean)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.estudos_mercado m
    where m.id::text = p_estudo
      and (public.eh_equipe_ou_admin() or public.membro_pode_usar(m.empreendimento_id, 'mercado'))
      and (
        not p_escrever
        or m.status in ('em_elaboracao', 'devolvido')
        or (m.status = 'enviado' and public.eh_admin())
      )
  )
$$;

revoke all on function public.estudo_mercado_acesso(text, boolean) from public, anon;
grant execute on function public.estudo_mercado_acesso(text, boolean) to authenticated, service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mercado', 'mercado', false, 20971520, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "mercado: quem edita o estudo envia arquivos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'mercado' and public.estudo_mercado_acesso((storage.foldername(name))[1], true));

create policy "mercado: quem vê o estudo lê os arquivos"
  on storage.objects for select to authenticated
  using (bucket_id = 'mercado' and public.estudo_mercado_acesso((storage.foldername(name))[1], false));

create policy "mercado: quem edita o estudo apaga arquivos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'mercado' and public.estudo_mercado_acesso((storage.foldername(name))[1], true));

-- Tarefas da IA ---------------------------------------------------------------------------------------

create table public.tarefas_ia_mercado (
  id           uuid primary key default gen_random_uuid(),
  estudo_id    uuid not null references public.estudos_mercado (id) on delete cascade,
  tipo         text not null check (tipo in ('ler_estudo', 'buscar_concorrentes')),
  -- Para ler_estudo: o id do estudo contratado (anexo) que a IA leu.
  alvo         text check (length(alvo) <= 100),
  status       text not null default 'rodando' check (status in ('rodando', 'pronta', 'falhou')),
  resultado    jsonb,
  erro         text check (length(erro) <= 300),
  criado_por   uuid references public.perfis (id) on delete set null,
  criado_em    timestamptz not null default now(),
  concluida_em timestamptz,
  -- Quando o resultado foi trazido para o estudo (ou descartado) pelo membro.
  aplicada_em  timestamptz
);

create index tarefas_ia_mercado_estudo_idx on public.tarefas_ia_mercado (estudo_id, criado_em desc);

comment on table public.tarefas_ia_mercado is 'Leitura de estudo contratado e busca de concorrentes pela IA, em segundo plano.';

alter table public.tarefas_ia_mercado enable row level security;
revoke all on public.tarefas_ia_mercado from anon, authenticated;
grant select on public.tarefas_ia_mercado to authenticated;
grant select, insert, update, delete on public.tarefas_ia_mercado to service_role;

create policy "tarefas da IA de mercado: quem vê o estudo acompanha"
  on public.tarefas_ia_mercado for select to authenticated
  using (public.estudo_mercado_acesso(estudo_id::text, false));
