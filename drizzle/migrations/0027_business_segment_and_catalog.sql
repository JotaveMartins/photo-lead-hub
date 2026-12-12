-- Segmento do negócio (escolhido no primeiro acesso) e módulo Entregas opcional.
-- Contas existentes ficam sem segmento: continuam vendo tudo como hoje até escolher.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS segmento text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS usa_entregas boolean;
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_segmento_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_segmento_check
  CHECK (segmento IS NULL OR segmento IN ('fotografia','cabines','ativacao','decoracao','buffet','som_luz','outro'));

-- Catálogo: como cada item é cobrado e quanto tempo ele costuma durar.
-- Itens existentes ficam como "por evento", que é como já eram usados.
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS unidade_cobranca text NOT NULL DEFAULT 'evento';
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS duracao_horas numeric;
ALTER TABLE public.services DROP CONSTRAINT IF EXISTS services_unidade_cobranca_check;
ALTER TABLE public.services ADD CONSTRAINT services_unidade_cobranca_check
  CHECK (unidade_cobranca IN ('evento','hora','unidade','pessoa'));
ALTER TABLE public.services DROP CONSTRAINT IF EXISTS services_duracao_horas_check;
ALTER TABLE public.services ADD CONSTRAINT services_duracao_horas_check
  CHECK (duracao_horas IS NULL OR (duracao_horas > 0 AND duracao_horas <= 240));
