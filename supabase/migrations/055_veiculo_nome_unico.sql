-- 055_veiculo_nome_unico.sql
--
-- O cadastro de veículo tinha dois campos: marca e modelo. O formulário virou
-- um campo só ("Veículo"), mas os carros cadastrados antes continuaram com o
-- nome partido nas duas colunas. A lista mostra as duas juntas ("Volkswagen
-- Polo") e o formulário editava só a segunda, então a marca ficava grudada na
-- frente, invisível e impossível de tirar: trocar "Polo" por "Gol" devolvia
-- "Volkswagen Gol".
--
-- Aqui o nome passa a morar inteiro em model. A coluna brand é NOT NULL desde
-- a 001 e continua existindo: fica string vazia, nunca NULL.
--
-- Quando o modelo já começa pela marca ("jetour" + "Jetour T1"), juntar os
-- dois duplicaria a palavra — nesses casos o modelo passa inteiro, sem prefixo.
--
-- Rodar de novo não faz nada: na segunda vez não sobra marca preenchida.

BEGIN;

UPDATE vehicles
SET
  model = CASE
    WHEN lower(btrim(model)) = lower(btrim(brand))
      OR left(lower(btrim(model)), length(btrim(brand)) + 1)
         = lower(btrim(brand)) || ' '
    THEN btrim(model)
    ELSE btrim(btrim(brand) || ' ' || btrim(model))
  END,
  brand = ''
WHERE btrim(coalesce(brand, '')) <> '';

COMMIT;

-- Conferência, para rodar depois (deve voltar 0 na primeira coluna):
--   SELECT count(*) FILTER (WHERE btrim(brand) <> '') AS ainda_com_marca,
--          count(*) AS total
--   FROM vehicles;
