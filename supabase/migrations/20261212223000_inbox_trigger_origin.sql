-- Cada trigger da Inbox pode definir a origem do lead que ele cria.
-- Triggers existentes ficam sem origem e continuam criando leads como "Tráfego Pago".
ALTER TABLE public.inbox_triggers ADD COLUMN IF NOT EXISTS origem text;

-- Contas novas: os triggers padrão já nascem com a origem correspondente.
CREATE OR REPLACE FUNCTION public.initialize_default_inbox_triggers()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.inbox_triggers (user_id, keyword, active, origem)
  SELECT NEW.id, defaults.keyword, true, defaults.origem
  FROM (VALUES
    ('vim pelo anúncio', 'Tráfego Pago'),
    ('informações sobre', NULL),
    ('vim pelo Instagram', 'Instagram'),
    ('vim pelo Google', 'Google')
  ) AS defaults(keyword, origem)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.inbox_triggers existing
    WHERE existing.user_id = NEW.id
      AND lower(btrim(existing.keyword)) = lower(defaults.keyword)
  );
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.initialize_default_inbox_triggers() FROM PUBLIC, anon, authenticated;
