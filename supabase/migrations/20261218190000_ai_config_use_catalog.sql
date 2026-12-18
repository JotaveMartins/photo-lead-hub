-- IA de atendimento: escolha entre usar o catálogo do CRM ou só o texto "Informações sobre o
-- negócio" da própria IA (útil para testar o atendimento de outro negócio na conta de admin).
ALTER TABLE public.ai_config ADD COLUMN IF NOT EXISTS use_catalog boolean NOT NULL DEFAULT true;
