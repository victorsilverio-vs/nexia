-- Correção: permissões do servidor (chave secreta / service_role).
--
-- Em projetos Supabase novos, tabelas criadas em public não dão leitura nem escrita ao service_role
-- (só TRIGGER, REFERENCES e TRUNCATE). O cadastro de membros criava o usuário, mas não conseguia
-- gravar plano, data do convite nem o registro de notificação.
--
-- O service_role ignora RLS, então o controle de quem pode o quê continua nas ações do servidor,
-- que sempre checam o papel de quem pediu antes de usar a chave secreta.

grant select, insert, update, delete on public.perfis to service_role;
grant select, insert, update, delete on public.dossies to service_role;
grant select, insert, update, delete on public.consentimentos to service_role;
grant select, insert, update, delete on public.notificacoes to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Tabelas futuras criadas pelas migrações já nascem com acesso do servidor.
-- (Papéis do navegador, anon e authenticated, continuam recebendo só o que cada migração conceder.)
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;
