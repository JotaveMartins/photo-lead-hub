ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS subcanal text,
  ADD COLUMN IF NOT EXISTS campanha text;

ALTER TABLE public.inbox_triggers
  ADD COLUMN IF NOT EXISTS subcanal text,
  ADD COLUMN IF NOT EXISTS campanha text;

COMMENT ON COLUMN public.leads.subcanal IS 'Plataforma ou detalhamento do canal, como Meta Ads ou Google Ads.';
COMMENT ON COLUMN public.leads.campanha IS 'Nome da campanha associada ao lead.';
COMMENT ON COLUMN public.inbox_triggers.subcanal IS 'Subcanal atribuído ao lead criado por este gatilho.';
COMMENT ON COLUMN public.inbox_triggers.campanha IS 'Campanha atribuída ao lead criado por este gatilho.';