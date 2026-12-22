-- Aluno só da Academy (ex.: venda pontual de consultoria): entra na Academy, sem acesso ao CRM.
-- has_active_crm_access() não reconhece o modo 'academy', então as políticas e gatilhos do CRM continuam fechados para ele.
do $$ declare c record;
begin
  for c in select conname from pg_constraint
    where contype = 'c' and conrelid = 'public.crm_account_access'::regclass
      and pg_get_constraintdef(oid) like '%legacy%'
  loop
    execute format('alter table public.crm_account_access drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.crm_account_access add constraint crm_account_access_mode_check
  check (mode in ('trial', 'manual', 'legacy', 'academy'));

create or replace function public.get_crm_account_access(p_user_id uuid default auth.uid())
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a public.crm_account_access; expiry timestamptz; status text;
begin
  if auth.uid() is null or (p_user_id is distinct from auth.uid() and not public.has_role(auth.uid(), 'admin')) then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  select * into a from public.crm_account_access where user_id = p_user_id;
  expiry := case when a.mode = 'trial' then a.trial_ends_at else a.valid_until end;
  status := case
    when public.has_role(p_user_id, 'admin') then 'admin'
    when coalesce((select bloqueado from public.profiles where user_id = p_user_id), false) then 'blocked'
    when a.user_id is null then 'unavailable'
    when a.mode in ('legacy', 'academy') then a.mode
    when a.mode = 'trial' and a.trial_started_at is null then 'pending_confirmation'
    when expiry is null or expiry <= now() then 'expired'
    else a.mode end;
  -- 'allowed' é o acesso ao CRM: o aluno só da Academy fica com false.
  return jsonb_build_object('user_id', p_user_id, 'status', status,
    'allowed', status in ('admin', 'legacy', 'trial', 'manual'), 'mode', a.mode, 'plan', a.plan,
    'trial_started_at', a.trial_started_at, 'expires_at', expiry, 'server_now', now(),
    'days_remaining', case when expiry > now() then ceil(extract(epoch from expiry - now()) / 86400)::int else 0 end);
end $$;
revoke all on function public.get_crm_account_access(uuid) from public, anon;
grant execute on function public.get_crm_account_access(uuid) to authenticated;

-- Aluno só da Academy vê as áreas liberadas na aba Alunos. Bloqueado, não vê nenhuma.
create or replace function public.academy_modules() returns text[]
language sql stable security definer set search_path = public as $$
  select case
    when a.access ->> 'status' in ('admin', 'legacy') then array['crm','growth','comercial','marketing','financas']
    when a.access ->> 'status' in ('trial', 'manual') then array(
      select distinct m from unnest(array['crm'] || coalesce((select modules from public.academy_students where user_id = auth.uid()), '{}')) m
    )
    when a.access ->> 'status' = 'blocked' and a.access ->> 'mode' = 'academy' then '{}'
    else coalesce((select modules from public.academy_students where user_id = auth.uid()), '{}')
  end from (select public.get_crm_account_access() as access) a
$$;
revoke all on function public.academy_modules() from public, anon;
grant execute on function public.academy_modules() to authenticated;

-- Nova ação do admin: grant_academy.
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
  elsif p_action = 'grant_academy' then
    update public.crm_account_access set mode = 'academy', plan = null, trial_started_at = null, trial_ends_at = null,
      valid_until = null, updated_at = now() where user_id = p_user_id;
    -- Aluno novo entra com todas as áreas. Quem já tinha liberação por área mantém a que tinha.
    insert into public.academy_students(user_id, modules)
      values (p_user_id, array['crm','growth','comercial','marketing','financas'])
      on conflict (user_id) do nothing;
  else raise exception 'Ação inválida'; end if;
  select * into updated from public.crm_account_access where user_id = p_user_id;
  insert into public.crm_access_audit(user_id, actor_id, action, previous_access, new_access, note)
    values(p_user_id, auth.uid(), p_action, to_jsonb(previous), to_jsonb(updated), coalesce(p_note, ''));
  return public.get_crm_account_access(p_user_id);
end $$;
revoke all on function public.admin_manage_crm_access(uuid, text, integer, text) from public, anon;
grant execute on function public.admin_manage_crm_access(uuid, text, integer, text) to authenticated;
notify pgrst, 'reload schema';
