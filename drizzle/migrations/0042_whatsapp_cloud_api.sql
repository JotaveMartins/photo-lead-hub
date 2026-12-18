-- WhatsApp oficial (API da Meta) no CRM, sempre em coexistência com o app WhatsApp Business.
-- Cada número conectado vira uma conexão em whatsapp_instances com provider = 'cloud_api',
-- então Inbox, leads, gatilhos e IA continuam usando a mesma tabela.
-- O token da Meta e os ids da conta ficam em whatsapp_cloud_accounts, que o navegador não lê
-- nem altera: só as Edge Functions (chave de serviço) acessam. O webhook só aceita números
-- que estão nessa tabela, então ninguém consegue "pegar" o número de outra conta pelo navegador.

alter table public.whatsapp_instances
  add column if not exists provider text not null default 'evolution';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'whatsapp_instances_provider_check'
  ) then
    alter table public.whatsapp_instances
      add constraint whatsapp_instances_provider_check check (provider in ('evolution', 'cloud_api'));
  end if;
end $$;

create table if not exists public.whatsapp_cloud_accounts (
  instance_id uuid primary key references public.whatsapp_instances(id) on delete cascade,
  user_id uuid not null,
  business_id text,
  waba_id text not null,
  phone_number_id text not null unique,
  display_phone_number text,
  verified_name text,
  is_coexistence boolean not null default true,
  access_token text not null,
  token_expires_at timestamptz,
  webhook_subscribed_at timestamptz,
  last_inbound_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists whatsapp_cloud_accounts_user_idx on public.whatsapp_cloud_accounts (user_id);
create index if not exists whatsapp_cloud_accounts_waba_idx on public.whatsapp_cloud_accounts (waba_id);

-- RLS ligado e nenhuma política: anon e authenticated não enxergam nada.
alter table public.whatsapp_cloud_accounts enable row level security;
revoke all on public.whatsapp_cloud_accounts from anon, authenticated;
grant all on public.whatsapp_cloud_accounts to service_role;

-- O navegador não pode transformar uma conexão em API oficial nem voltar uma para Evolution:
-- só o backend (whatsapp-cloud-connect) define o provider.
create or replace function public.protect_whatsapp_instance_provider()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') in ('anon', 'authenticated') then
    if tg_op = 'INSERT' and new.provider is distinct from 'evolution' then
      raise exception 'provider só pode ser definido pelo backend' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' and new.provider is distinct from old.provider then
      raise exception 'provider só pode ser alterado pelo backend' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_whatsapp_instance_provider on public.whatsapp_instances;
create trigger protect_whatsapp_instance_provider
  before insert or update on public.whatsapp_instances
  for each row execute function public.protect_whatsapp_instance_provider();
