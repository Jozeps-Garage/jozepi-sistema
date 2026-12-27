-- Remendo da 057: fecha a tabela de backup.
--
-- A 057 criava a tabela sem RLS e o Supabase avisou, com razão: tudo em
-- `public` é publicado pela API, e esta tabela guarda preço cobrado por item
-- de OS. Como o sistema é multi-oficina, um usuário logado de outra oficina
-- poderia ler os valores.
--
-- Rode isto se você JÁ rodou a 057. Se ainda não rodou, não precisa: a 057
-- corrigida já faz isso sozinha.
--
-- Pode rodar duas vezes sem problema; não apaga nem altera nada guardado.

ALTER TABLE public.backup_057_selante_para_cera ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.backup_057_selante_para_cera FROM anon, authenticated;

-- Conferir: rowsecurity tem que voltar true.
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename = 'backup_057_selante_para_cera';
