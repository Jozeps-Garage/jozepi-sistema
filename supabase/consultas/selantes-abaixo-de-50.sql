-- CONFERIR ANTES DE MUDAR: quais "Selante" seriam trocados por "Cera".
--
-- Não altera nada. Rode no SQL Editor e olhe a lista antes de aplicar a
-- migration 057.
--
-- O preço cobrado (unit_price) NÃO muda com a troca: só muda qual serviço a
-- linha diz que foi feito, então o total de cada OS fica igual.

SELECT
  so.scheduled_date                        AS data,
  c.name                                   AS cliente,
  s.name                                   AS servico_hoje,
  i.quantity                               AS qtd,
  i.unit_price                             AS valor_unitario,
  i.subtotal                               AS subtotal,
  CASE
    WHEN i.unit_price = 0 THEN 'valor zerado — a tela mostra o preço do catálogo (R$ 100), FORA da troca'
    WHEN i.unit_price < 50 THEN 'vira Cera'
    ELSE 'fica como está'
  END                                      AS o_que_acontece
FROM service_order_items i
JOIN services       s  ON s.id  = i.service_id
JOIN service_orders so ON so.id = i.service_order_id
LEFT JOIN clients   c  ON c.id  = so.client_id
WHERE lower(btrim(s.name)) = 'selante'
ORDER BY i.unit_price, so.scheduled_date;

-- Um resumo, para conferir de relance:
SELECT
  count(*) FILTER (WHERE i.unit_price > 0 AND i.unit_price < 50) AS linhas_que_viram_cera,
  count(*) FILTER (WHERE i.unit_price = 0)                       AS linhas_com_valor_zerado,
  count(*) FILTER (WHERE i.unit_price >= 50)                     AS linhas_que_ficam,
  count(*)                                                       AS total_de_selantes
FROM service_order_items i
JOIN services s ON s.id = i.service_id
WHERE lower(btrim(s.name)) = 'selante';
