-- Robustez do banco: limpeza automática do webhook_logs e índices que faltavam.
-- Não apaga dados de clientes: só registros técnicos de webhook com mais de 30 dias.

-- 1. webhook_logs: índice por data (para a limpeza) e por conta/instância (diagnóstico de entrega).
create index if not exists idx_webhook_logs_created_at on public.webhook_logs (created_at);
create index if not exists idx_webhook_logs_user_instance on public.webhook_logs (user_id, instance_key, created_at desc);

-- Apaga em lotes para nunca segurar a tabela por muito tempo.
-- O webhook continua gravando normalmente enquanto a limpeza roda.
create or replace function public.purge_old_webhook_logs(p_keep_days integer default 30, p_batch integer default 20000)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted integer;
begin
  delete from public.webhook_logs
  where id in (
    select id from public.webhook_logs
    where created_at < now() - make_interval(days => greatest(p_keep_days, 7))
    order by created_at
    limit greatest(p_batch, 1)
  );
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.purge_old_webhook_logs(integer, integer) from public, anon, authenticated;

-- A cada 15 minutos apaga até 20 mil registros antigos: zera o acúmulo atual em cerca de um dia
-- e depois mantém só os últimos 30 dias. Roda dentro do banco, sem chamada HTTP.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'purge-old-webhook-logs';
    perform cron.schedule('purge-old-webhook-logs', '*/15 * * * *', 'select public.purge_old_webhook_logs(30, 20000)');
  end if;
end $$;

-- 2. Índices das consultas mais frequentes do CRM.
create index if not exists idx_leads_user_created on public.leads (user_id, created_at desc) where deleted_at is null;
create index if not exists idx_inbox_msg_conv_created on public.inbox_messages (conversation_id, created_at desc);
create index if not exists idx_inbox_conv_user_updated on public.inbox_conversations (user_id, updated_at desc);

-- 3. Chaves estrangeiras sem índice (exclusões e junções lentas conforme o volume cresce).
create index if not exists idx_inbox_conversations_lead_id on public.inbox_conversations (lead_id);
create index if not exists idx_inbox_conversations_assigned_to on public.inbox_conversations (assigned_to);
create index if not exists idx_lead_stage_history_to_stage on public.lead_stage_history (to_stage_id);
create index if not exists idx_lead_stage_history_from_stage on public.lead_stage_history (from_stage_id);
create index if not exists idx_leads_whatsapp_instance_id on public.leads (whatsapp_instance_id);
create index if not exists idx_leads_stage_id on public.leads (stage_id);
create index if not exists idx_leads_package_id on public.leads (package_id);
create index if not exists idx_cobrancas_cliente_id on public.cobrancas (cliente_id);
create index if not exists idx_cobrancas_lead_id on public.cobrancas (lead_id);
create index if not exists idx_slide_photos_photo_id on public.slide_photos (photo_id);
create index if not exists idx_events_lead_id on public.events (lead_id);
create index if not exists idx_events_cliente_id on public.events (cliente_id);
create index if not exists idx_events_user_id on public.events (user_id);
create index if not exists idx_events_service_id on public.events (service_id);
create index if not exists idx_entregas_event_id on public.entregas (event_id);
create index if not exists idx_entregas_lead_id on public.entregas (lead_id);
create index if not exists idx_entregas_service_id on public.entregas (service_id);
create index if not exists idx_entregas_stage_id on public.entregas (stage_id);
create index if not exists idx_lead_notes_lead_id on public.lead_notes (lead_id);
create index if not exists idx_gallery_media_section_id on public.gallery_media (section_id);
create index if not exists idx_whatsapp_instances_user_id on public.whatsapp_instances (user_id);
create index if not exists idx_delivery_stage_history_to_stage on public.delivery_stage_history (to_stage_id);
create index if not exists idx_delivery_stage_history_from_stage on public.delivery_stage_history (from_stage_id);
create index if not exists idx_despesas_evento_id on public.despesas (evento_id);
create index if not exists idx_contratos_cliente_id on public.contratos (cliente_id);
create index if not exists idx_contratos_lead_id on public.contratos (lead_id);
create index if not exists idx_contratos_user_id on public.contratos (user_id);
create index if not exists idx_scheduled_posts_social_account_id on public.scheduled_posts (social_account_id);
create index if not exists idx_lead_admin_tags_admin_id on public.lead_admin_tags (admin_id);
create index if not exists idx_crm_access_audit_user_id on public.crm_access_audit (user_id);
create index if not exists idx_crm_access_audit_actor_id on public.crm_access_audit (actor_id);
create index if not exists idx_packages_user_id on public.packages (user_id);
create index if not exists idx_galleries_lead_id on public.galleries (lead_id);
create index if not exists idx_galleries_cliente_id on public.galleries (cliente_id);
create index if not exists idx_gallery_favorites_media_id on public.gallery_favorites (media_id);
create index if not exists idx_package_services_service_id on public.package_services (service_id);
create index if not exists idx_messages_lead_id on public.messages (lead_id);
create index if not exists idx_messages_user_id on public.messages (user_id);
create index if not exists idx_equipamento_alocacoes_equipamento_id on public.equipamento_alocacoes (equipamento_id);
create index if not exists idx_inbox_quick_replies_user_id on public.inbox_quick_replies (user_id);
create index if not exists idx_ai_files_user_id on public.ai_files (user_id);
create index if not exists idx_academy_progress_lesson_id on public.academy_progress (lesson_id);
