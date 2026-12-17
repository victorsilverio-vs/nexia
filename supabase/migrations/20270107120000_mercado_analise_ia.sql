-- Estudo de mercado: a IA faz a análise completa (pesquisa + estimativas marcadas) e devolve perguntas
-- para o membro afinar. Novo tipo de tarefa em segundo plano; o resultado chega direto ao membro.
-- A conclusão do estudo continua passando pela Mesa do Victor.

alter table public.tarefas_ia_mercado drop constraint tarefas_ia_mercado_tipo_check;
alter table public.tarefas_ia_mercado
  add constraint tarefas_ia_mercado_tipo_check
  check (tipo in ('ler_estudo', 'buscar_concorrentes', 'analisar_mercado'));

comment on table public.tarefas_ia_mercado is
  'Análise de mercado, leitura de estudo contratado e busca de concorrentes pela IA, em segundo plano.';
