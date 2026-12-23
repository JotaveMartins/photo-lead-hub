-- Catálogo: fotos do produto e valores por duração. A IA de atendimento usa os dois.
-- Só acrescenta colunas; as políticas RLS de services continuam as mesmas.
alter table public.services
  add column if not exists fotos text[] not null default '{}',
  add column if not exists precos jsonb not null default '[]'::jsonb;

alter table public.services drop constraint if exists services_fotos_max;
alter table public.services add constraint services_fotos_max check (cardinality(fotos) <= 4);
alter table public.services drop constraint if exists services_precos_lista;
alter table public.services add constraint services_precos_lista check (jsonb_typeof(precos) = 'array');

comment on column public.services.fotos is 'URLs públicas (bucket ai-files) em JPEG, na ordem de envio. Máximo 4.';
comment on column public.services.precos is 'Outras durações além da padrão: [{"horas": 4, "valor": 1450}]';
notify pgrst, 'reload schema';
