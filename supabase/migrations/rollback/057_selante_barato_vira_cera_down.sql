-- ============================================================
-- DESFAZ a migration 057 (Selante abaixo de R$ 50 virou Cera).
--
-- Devolve cada linha ao serviço que ela tinha, usando a tabela que a 057
-- gravou antes de mexer. Só volta o que a 057 moveu: linhas que já eram Cera
-- antes não são tocadas.
--
-- ⚠️ Se a tabela backup_057_selante_para_cera já tiver sido apagada, não há
-- como desfazer — não existe no banco nenhum outro registro de quais linhas
-- eram Selante.
-- ============================================================

BEGIN;

UPDATE service_order_items i
SET service_id = b.service_id_antigo
FROM public.backup_057_selante_para_cera b
WHERE i.id = b.item_id;

-- A tabela de apoio sai junto: desfeita a troca, ela não descreve mais nada.
DROP TABLE IF EXISTS public.backup_057_selante_para_cera;

COMMIT;
