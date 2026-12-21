-- Leads qualificados para a Meta (API de Conversões para mensagens comerciais).
-- Quando um lead que chegou por anúncio de clique para o WhatsApp entra numa etapa marcada como
-- "qualificado" (ou em Fechado Ganho), o CRM avisa a Meta. A campanha passa a aprender com quem
-- vira cliente de verdade, e não só com quem manda mensagem.
--
-- 1. inbox_conversations guarda o clique do anúncio (ctwa_clid) que chega no webhook.
-- 2. meta_conversion_settings: configuração por conta (dataset, página, WABA, etapas). Só o
--    admin altera, porque o envio usa o token da Avanzo; o dono da conta só lê.
-- 3. meta_conversion_events: fila de eventos, um por lead e tipo de evento (a Meta não remove
--    duplicados nessa API, então o CRM garante isso). O navegador só lê.
-- 4. Trigger em leads coloca o evento na fila; a Edge Function meta-conversions envia.

alter table public.inbox_conversations
  add column if not exists ad_ctwa_clid text,
  add column if not exists ad_source_id text,
  add column if not exists ad_source_type text,
  add column if not exists ad_source_url text,
  add column if not exists ad_clicked_at timestamptz;

create index if not exists inbox_conversations_lead_ad_idx
  on public.inbox_conversations (lead_id, ad_clicked_at desc)
  where ad_ctwa_clid is not null;

create table if not exists public.meta_conversion_settings (
  user_id uuid primary key,
  enabled boolean not null default false,
  dataset_id text,
  page_id text,
  waba_id text,
  qualified_stage_ids uuid[] not null default '{}',
  send_lead_submitted boolean not null default false,
  send_purchase boolean not null default true,
  send_without_ad_click boolean not null default false,
  test_event_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

alter table public.meta_conversion_settings enable row level security;
revoke all on public.meta_conversion_settings from anon;
grant select, insert, update, delete on public.meta_conversion_settings to authenticated;
grant all on public.meta_conversion_settings to service_role;

drop policy if exists "meta_conversion_settings_select" on public.meta_conversion_settings;
create policy "meta_conversion_settings_select" on public.meta_conversion_settings
  for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

drop policy if exists "meta_conversion_settings_admin_insert" on public.meta_conversion_settings;
create policy "meta_conversion_settings_admin_insert" on public.meta_conversion_settings
  for insert to authenticated
  with check (public.has_role(auth.uid(), 'admin'));

drop policy if exists "meta_conversion_settings_admin_update" on public.meta_conversion_settings;
create policy "meta_conversion_settings_admin_update" on public.meta_conversion_settings
  for update to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

drop policy if exists "meta_conversion_settings_admin_delete" on public.meta_conversion_settings;
create policy "meta_conversion_settings_admin_delete" on public.meta_conversion_settings
  for delete to authenticated
  using (public.has_role(auth.uid(), 'admin'));

create table if not exists public.meta_conversion_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  lead_id uuid not null references public.leads(id) on delete cascade,
  event_name text not null check (event_name in ('LeadSubmitted', 'QualifiedLead', 'Purchase')),
  stage_id uuid,
  status text not null default 'pending' check (status in ('pending', 'sent', 'skipped', 'error')),
  attempts integer not null default 0,
  event_time timestamptz not null default now(),
  ctwa_clid text,
  value numeric,
  detail text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (lead_id, event_name)
);

create index if not exists meta_conversion_events_pending_idx
  on public.meta_conversion_events (created_at) where status in ('pending', 'error');
create index if not exists meta_conversion_events_user_idx
  on public.meta_conversion_events (user_id, created_at desc);

alter table public.meta_conversion_events enable row level security;
revoke all on public.meta_conversion_events from anon, authenticated;
grant select on public.meta_conversion_events to authenticated;
grant all on public.meta_conversion_events to service_role;

drop policy if exists "meta_conversion_events_select" on public.meta_conversion_events;
create policy "meta_conversion_events_select" on public.meta_conversion_events
  for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

-- Coloca na fila os eventos do lead quando ele é criado ou muda de etapa.
create or replace function public.enqueue_meta_conversion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  cfg public.meta_conversion_settings;
  v_role text;
begin
  select * into cfg from public.meta_conversion_settings where user_id = new.user_id and enabled;
  if not found or new.deleted_at is not null then
    return new;
  end if;

  if tg_op = 'INSERT' and cfg.send_lead_submitted then
    insert into public.meta_conversion_events (user_id, lead_id, event_name, stage_id)
    values (new.user_id, new.id, 'LeadSubmitted', new.stage_id)
    on conflict (lead_id, event_name) do nothing;
  end if;

  if new.stage_id is null or (tg_op = 'UPDATE' and new.stage_id is not distinct from old.stage_id) then
    return new;
  end if;

  if new.stage_id = any(cfg.qualified_stage_ids) then
    insert into public.meta_conversion_events (user_id, lead_id, event_name, stage_id)
    values (new.user_id, new.id, 'QualifiedLead', new.stage_id)
    on conflict (lead_id, event_name) do nothing;
  end if;

  if cfg.send_purchase then
    select stage_role into v_role from public.pipeline_stages where id = new.stage_id and user_id = new.user_id;
    if v_role = 'won' then
      insert into public.meta_conversion_events (user_id, lead_id, event_name, stage_id, value)
      values (new.user_id, new.id, 'Purchase', new.stage_id, new.valor)
      on conflict (lead_id, event_name) do nothing;
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.enqueue_meta_conversion() from public, anon, authenticated;

drop trigger if exists enqueue_meta_conversion on public.leads;
create trigger enqueue_meta_conversion
  after insert or update of stage_id on public.leads
  for each row execute function public.enqueue_meta_conversion();

-- Recupera os cliques de anúncio dos últimos 30 dias que já estão em webhook_logs (Evolution),
-- para os leads atuais também poderem ser enviados. Só preenche conversas sem clique gravado.
with clicks as (
  select distinct on (w.user_id, d.digits)
    w.user_id,
    d.digits,
    w.payload->'data'->'contextInfo'->'externalAdReply' as ad,
    w.created_at
  from public.webhook_logs w
  cross join lateral (
    select regexp_replace(split_part(coalesce(
      nullif(w.payload->'data'->'key'->>'remoteJidAlt', ''),
      w.payload->'data'->'key'->>'remoteJid'), '@', 1), '\D', '', 'g') as digits
  ) d
  where w.created_at > now() - interval '30 days'
    and w.event = 'messages.upsert'
    and w.user_id is not null
    and coalesce(w.payload->'data'->'contextInfo'->'externalAdReply'->>'ctwaClid', '') <> ''
    and coalesce((w.payload->'data'->'key'->>'fromMe')::boolean, false) = false
  order by w.user_id, d.digits, w.created_at desc
)
update public.inbox_conversations c set
  ad_ctwa_clid = clicks.ad->>'ctwaClid',
  ad_source_id = clicks.ad->>'sourceId',
  ad_source_type = clicks.ad->>'sourceType',
  ad_source_url = clicks.ad->>'sourceUrl',
  ad_clicked_at = clicks.created_at
from clicks
where c.user_id = clicks.user_id
  and c.ad_ctwa_clid is null
  and clicks.digits <> ''
  and (c.contact_number = clicks.digits or c.contact_lid = clicks.digits);
