-- ============================================================
-- Notas do Início
--
-- Lista rápida que aparece no topo do Início: o que comprar, quem atender, o
-- que não pode esquecer. É da oficina, não do aparelho: escrita no celular,
-- aparece no computador.
--
-- Nota resolvida não é apagada, só recebe `done_at`. Assim o "Desfazer" existe
-- e um toque errado não perde o que estava escrito.
--
-- Pode rodar mais de uma vez sem estragar nada.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.dashboard_notes (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workshop_id  UUID NOT NULL REFERENCES public.workshops(id) ON DELETE CASCADE,
  body         TEXT NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 500),
  done_at      TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- A tela só pede as que faltam resolver, da mais nova para a mais antiga.
CREATE INDEX IF NOT EXISTS dashboard_notes_abertas_idx
  ON public.dashboard_notes (workshop_id, created_at DESC)
  WHERE done_at IS NULL;

ALTER TABLE public.dashboard_notes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.dashboard_notes FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.dashboard_notes TO authenticated;

DROP POLICY IF EXISTS dashboard_notes_select_own_workshop ON public.dashboard_notes;
CREATE POLICY dashboard_notes_select_own_workshop
  ON public.dashboard_notes FOR SELECT TO authenticated
  USING (workshop_id IN (SELECT profiles.workshop_id FROM public.profiles WHERE profiles.id = auth.uid()));

DROP POLICY IF EXISTS dashboard_notes_insert_own_workshop ON public.dashboard_notes;
CREATE POLICY dashboard_notes_insert_own_workshop
  ON public.dashboard_notes FOR INSERT TO authenticated
  WITH CHECK (workshop_id IN (SELECT profiles.workshop_id FROM public.profiles WHERE profiles.id = auth.uid()));

DROP POLICY IF EXISTS dashboard_notes_update_own_workshop ON public.dashboard_notes;
CREATE POLICY dashboard_notes_update_own_workshop
  ON public.dashboard_notes FOR UPDATE TO authenticated
  USING (workshop_id IN (SELECT profiles.workshop_id FROM public.profiles WHERE profiles.id = auth.uid()))
  WITH CHECK (workshop_id IN (SELECT profiles.workshop_id FROM public.profiles WHERE profiles.id = auth.uid()));

-- Faz a API do Supabase enxergar a tabela nova na hora.
NOTIFY pgrst, 'reload schema';
