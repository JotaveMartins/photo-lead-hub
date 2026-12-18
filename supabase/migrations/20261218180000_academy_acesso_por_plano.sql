-- Academy por tipo de conta:
-- - cliente da assessoria (acesso sem prazo, modo legacy): todas as áreas;
-- - teste grátis de 60 dias e plano só do CRM: área CRM, mais o que o admin liberar na aba Alunos;
-- - admin: tudo.
create or replace function public.academy_modules() returns text[]
language sql stable security definer set search_path = public as $$
  select case
    when status in ('admin', 'legacy') then array['crm','growth','comercial','marketing','financas']
    when status in ('trial', 'manual') then array(
      select distinct m from unnest(array['crm'] || coalesce((select modules from public.academy_students where user_id = auth.uid()), '{}')) m
    )
    else coalesce((select modules from public.academy_students where user_id = auth.uid()), '{}')
  end from (select public.get_crm_account_access() ->> 'status' as status) a
$$;
revoke all on function public.academy_modules() from public, anon;
grant execute on function public.academy_modules() to authenticated;

-- Admin passa a poder marcar uma conta como cliente da assessoria (acesso sem prazo, Academy completa).
-- Serve para corrigir contas de clientes que entraram como teste grátis.
create or replace function public.admin_manage_crm_access(p_user_id uuid, p_action text, p_days integer default null, p_note text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare previous public.crm_account_access; updated public.crm_account_access;
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin') then
    raise exception 'Somente administradores podem alterar o acesso' using errcode = '42501';
  end if;
  if length(coalesce(p_note, '')) > 500 then raise exception 'Observação muito longa'; end if;
  select * into previous from public.crm_account_access where user_id = p_user_id for update;
  if not found then raise exception 'Conta não encontrada'; end if;
  if public.has_role(p_user_id, 'admin') then raise exception 'Administradores não precisam de plano'; end if;
  if p_action = 'extend_trial' then
    if previous.mode <> 'trial' or previous.trial_started_at is null then raise exception 'A conta não possui teste iniciado'; end if;
    if p_days is null or p_days < 1 or p_days > 60 then raise exception 'Informe entre 1 e 60 dias'; end if;
    update public.crm_account_access set trial_ends_at = greatest(now(), trial_ends_at) + p_days * interval '1 day', updated_at = now() where user_id = p_user_id;
  elsif p_action in ('grant_semestral', 'grant_anual') then
    update public.crm_account_access set mode = 'manual',
      plan = case when p_action = 'grant_semestral' then 'semestral' else 'anual' end,
      valid_until = greatest(now(), case when previous.mode = 'manual' then previous.valid_until end)
        + case when p_action = 'grant_semestral' then interval '6 months' else interval '1 year' end,
      updated_at = now() where user_id = p_user_id;
  elsif p_action = 'grant_cliente' then
    update public.crm_account_access set mode = 'legacy', plan = null, trial_started_at = null, trial_ends_at = null,
      valid_until = null, updated_at = now() where user_id = p_user_id;
  else raise exception 'Ação inválida'; end if;
  select * into updated from public.crm_account_access where user_id = p_user_id;
  insert into public.crm_access_audit(user_id, actor_id, action, previous_access, new_access, note)
    values(p_user_id, auth.uid(), p_action, to_jsonb(previous), to_jsonb(updated), coalesce(p_note, ''));
  return public.get_crm_account_access(p_user_id);
end $$;
revoke all on function public.admin_manage_crm_access(uuid, text, integer, text) from public, anon;
grant execute on function public.admin_manage_crm_access(uuid, text, integer, text) to authenticated;
