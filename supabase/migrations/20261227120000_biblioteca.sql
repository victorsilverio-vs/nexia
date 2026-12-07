-- Biblioteca de modelos (pedido do Victor): contratos padrão e outros documentos para o membro baixar.
--
--   * Só o admin sobe, edita, publica e apaga modelos. Equipe e admin veem todos (inclusive os não publicados).
--   * Um passo de cada vez: o membro vê o modelo publicado a partir da etapa escolhida, pela etapa mais
--     avançada dos empreendimentos de que participa (sem empreendimento ou sem etapa = etapa 1).
--   * Parceiro não vê a biblioteca.
--   * Arquivos no bucket privado "biblioteca" (PDF ou Word, até 20 MB); o membro só lê o arquivo do modelo que vê.

/** Etapa do membro logado: a mais avançada dos empreendimentos de que participa; 1 se não tiver. */
create function public.etapa_do_membro()
returns smallint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(max(e.etapa_atual), 1)::smallint
  from public.participacoes p
  join public.empreendimentos e on e.id = p.empreendimento_id
  where p.membro_id = auth.uid()
$$;

revoke all on function public.etapa_do_membro() from public, anon;
grant execute on function public.etapa_do_membro() to authenticated, service_role;

create table public.biblioteca_modelos (
  id             bigint generated always as identity primary key,
  titulo         text not null check (length(trim(titulo)) between 3 and 150),
  descricao      text check (length(descricao) <= 1000),
  categoria      text not null default 'Contratos' check (length(trim(categoria)) between 2 and 60),
  etapa_minima   smallint not null default 1 check (etapa_minima between 1 and 7),
  arquivo        text not null unique check (starts_with(arquivo, 'modelos/') and length(arquivo) <= 300),
  nome_arquivo   text not null check (length(nome_arquivo) between 1 and 200),
  publicado      boolean not null default false,
  criado_por     uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now()
);

create index biblioteca_modelos_categoria_idx on public.biblioteca_modelos (categoria, titulo);
comment on table public.biblioteca_modelos is 'Modelos (contratos padrão etc.) que o admin publica para os membros, por etapa.';

alter table public.biblioteca_modelos enable row level security;
revoke all on public.biblioteca_modelos from anon, authenticated;
grant select on public.biblioteca_modelos to authenticated;
grant insert (titulo, descricao, categoria, etapa_minima, arquivo, nome_arquivo, publicado) on public.biblioteca_modelos to authenticated;
grant update (titulo, descricao, categoria, etapa_minima, publicado, atualizado_em) on public.biblioteca_modelos to authenticated;
grant delete on public.biblioteca_modelos to authenticated;
grant select, insert, update, delete on public.biblioteca_modelos to service_role;

create policy "biblioteca: equipe/admin veem tudo; membro vê os publicados da sua etapa"
  on public.biblioteca_modelos for select to authenticated
  using (
    public.eh_equipe_ou_admin()
    or (publicado and public.papel_de(auth.uid()) = 'membro' and etapa_minima <= public.etapa_do_membro())
  );

create policy "biblioteca: só o admin cria"
  on public.biblioteca_modelos for insert to authenticated
  with check (public.eh_admin());

create policy "biblioteca: só o admin altera"
  on public.biblioteca_modelos for update to authenticated
  using (public.eh_admin())
  with check (public.eh_admin());

create policy "biblioteca: só o admin apaga"
  on public.biblioteca_modelos for delete to authenticated
  using (public.eh_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'biblioteca', 'biblioteca', false, 20971520,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do nothing;

create policy "biblioteca: só o admin envia arquivos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'biblioteca' and public.eh_admin());

create policy "biblioteca: só o admin apaga arquivos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'biblioteca' and public.eh_admin());

-- O membro lê só o arquivo de um modelo que ele vê (o RLS da tabela decide).
create policy "biblioteca: equipe/admin leem; membro lê o arquivo do modelo que vê"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'biblioteca'
    and (public.eh_equipe_ou_admin() or exists (select 1 from public.biblioteca_modelos m where m.arquivo = name))
  );
