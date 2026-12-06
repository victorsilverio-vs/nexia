-- Dica do Victor para a IA refazer o rascunho do planejamento de um membro (pedido do Victor).
--
--   * O admin escreve o que sabe da pessoa (ou anotações da reunião) e pede um rascunho novo. A dica fica
--     guardada no planejamento e vale para os próximos rascunhos daquele membro, até o admin mudar ou apagar.
--   * Antes de cada rascunho novo da IA, o rascunho atual é guardado, para o admin poder voltar a ele.
--   * Tudo continua rascunho: o membro só vê o que o admin publicar. A tabela já tem RLS (só admin).

alter table public.planejamentos
  add column dica text check (length(dica) <= 8000),
  add column dica_atualizada_em timestamptz,
  add column conteudo_anterior jsonb;

comment on column public.planejamentos.dica is 'Dica do Victor sobre este membro para a IA (prevalece sobre o dossiê). Nunca visível ao membro.';
comment on column public.planejamentos.conteudo_anterior is 'Rascunho anterior ao último gerado pela IA, para voltar.';
