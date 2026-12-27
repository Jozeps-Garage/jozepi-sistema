-- ============================================================
-- Selante cobrado abaixo de R$ 50 passa a constar como Cera.
--
-- Rode ANTES a consulta supabase/consultas/selantes-abaixo-de-50.sql para ver
-- quais linhas serão afetadas. Ela não altera nada.
--
-- O que muda e o que não muda:
--   * muda — qual serviço a linha da OS diz que foi feito;
--   * fica — o valor cobrado (unit_price). O total de cada OS não se move um
--            centavo, e `subtotal` é coluna gerada, então acompanha sozinha.
--
-- Linhas com unit_price = 0 ficam de fora de propósito: não foram cobradas
-- abaixo de R$ 50 — a tela mostra nelas o preço do catálogo (R$ 100,00).
--
-- ⚠️ Isto edita histórico de OS já fechadas. Como não dá para adivinhar depois
-- quais linhas eram Selante, a migration guarda a lista numa tabela antes de
-- mexer. É ela que torna o rollback possível; não a apague enquanto houver
-- chance de voltar atrás.
-- ============================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.backup_057_selante_para_cera (
  item_id            UUID PRIMARY KEY,
  service_id_antigo  UUID NOT NULL,
  unit_price         NUMERIC(10, 2) NOT NULL,
  movido_em          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Tudo que vive em `public` é publicado pela API do Supabase. Esta tabela
-- guarda preço cobrado por item de OS, e o sistema é multi-oficina, então
-- sem isto um usuário logado de outra oficina poderia ler os valores daqui.
--
-- RLS ligada e NENHUMA policy: é de propósito. Sem policy ninguém passa pela
-- API. Quem precisa dela é o rollback, que roda no SQL Editor como dono do
-- banco e não esbarra em RLS. A tabela não é lida por tela nenhuma.
ALTER TABLE public.backup_057_selante_para_cera ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.backup_057_selante_para_cera FROM anon, authenticated;

-- Só faz sentido dentro da mesma oficina: Selante e Cera têm que ser as duas
-- do mesmo dono, senão a OS passaria a apontar para o serviço de outra conta.
WITH par AS (
  SELECT selante.id AS selante_id, cera.id AS cera_id
  FROM services selante
  JOIN services cera
    ON cera.workshop_id = selante.workshop_id
   AND lower(btrim(cera.name)) = 'cera'
  WHERE lower(btrim(selante.name)) = 'selante'
),
alvo AS (
  SELECT i.id, i.service_id, i.unit_price, par.cera_id
  FROM service_order_items i
  JOIN par ON par.selante_id = i.service_id
  WHERE i.unit_price > 0
    AND i.unit_price < 50
),
guardado AS (
  INSERT INTO public.backup_057_selante_para_cera
    (item_id, service_id_antigo, unit_price)
  SELECT id, service_id, unit_price FROM alvo
  ON CONFLICT (item_id) DO NOTHING
  RETURNING item_id
)
UPDATE service_order_items i
SET service_id = alvo.cera_id
FROM alvo
WHERE i.id = alvo.id
  AND (SELECT count(*) FROM guardado) >= 0;

COMMIT;

-- Conferir depois de rodar:
--
--   -- tem que voltar zero:
--   SELECT count(*) FROM service_order_items i
--   JOIN services s ON s.id = i.service_id
--   WHERE lower(btrim(s.name)) = 'selante'
--     AND i.unit_price > 0 AND i.unit_price < 50;
--
--   -- quantas linhas foram movidas:
--   SELECT count(*) FROM public.backup_057_selante_para_cera;
