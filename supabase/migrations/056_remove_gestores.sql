-- 056_remove_gestores.sql
--
-- Desfaz a 053: a Central de Gestores saiu do sistema. O código já foi
-- removido nesta mesma mudança; aqui saem as duas tabelas que ela criava.
--
-- ATENÇÃO: isto apaga as conversas salvas com os gestores, e não tem volta.
-- Nenhuma outra parte do sistema lê essas tabelas — a leitura de nota do
-- fornecedor, que também usa a Anthropic, nunca gravou nelas e continua
-- funcionando sem elas.
--
-- Rode só quando tiver certeza de que não quer o histórico. Enquanto não
-- rodar, as tabelas ficam paradas no banco sem atrapalhar nada: o sistema
-- não as procura mais.
--
-- As políticas de RLS e os índices caem junto com as tabelas, sem precisar
-- de DROP próprio. agent_messages sai primeiro porque aponta para
-- agent_threads.

BEGIN;

DROP TABLE IF EXISTS agent_messages;
DROP TABLE IF EXISTS agent_threads;

COMMIT;

-- Conferência, para rodar depois (deve voltar nenhuma linha):
--   SELECT tablename FROM pg_tables
--   WHERE schemaname = 'public' AND tablename LIKE 'agent_%';
