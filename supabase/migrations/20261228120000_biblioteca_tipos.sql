-- Biblioteca: lista de contratos que todo incorporador precisa (definida no código, por etapa).
-- Cada modelo pode ocupar um tipo da lista; o admin vê os tipos que ainda não têm modelo.

alter table public.biblioteca_modelos
  add column tipo text unique check (tipo ~ '^[a-z0-9_]{2,60}$');

comment on column public.biblioteca_modelos.tipo is 'Tipo de contrato da lista padrão (src/lib/biblioteca/tipos.ts); nulo = modelo avulso.';

grant insert (tipo), update (tipo) on public.biblioteca_modelos to authenticated;
