-- Busca de mensagens do Inbox rápida e sem acento.
-- Antes, a busca passava pelas regras de acesso linha a linha em toda a tabela
-- (6 s para contas grandes, perto do limite de 8 s) e falhava sem aviso.

-- Mensagens de uma conta, das mais novas para as mais antigas.
create index if not exists idx_inbox_msg_user_created
  on public.inbox_messages (user_id, created_at desc);

-- Texto em minúsculas e sem acento, para "ola" achar "Olá".
create or replace function public.inbox_search_normalize(p_text text)
returns text
language sql immutable parallel safe set search_path = public
as $$
  select translate(lower(coalesce(p_text, '')),
    'áàâãäåéèêëíìîïóòôõöúùûüçñ',
    'aaaaaaeeeeiiiiooooouuuucn');
$$;

-- Só o dono da conta (com acesso ativo ao CRM) ou um admin pesquisa as mensagens da conta.
-- Mesmas regras de leitura de inbox_messages, checadas uma vez por busca.
create or replace function public.search_inbox_messages(p_user_id uuid, p_term text)
returns table (conversation_id uuid, body text, "timestamp" timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = public
as $$
declare
  v_caller uuid := auth.uid();
  v_term text := public.inbox_search_normalize(btrim(coalesce(p_term, '')));
  v_pattern text;
begin
  if v_caller is null or p_user_id is null or length(v_term) < 2 or length(v_term) > 200 then
    return;
  end if;
  if not (public.has_active_crm_access(v_caller)
          and (v_caller = p_user_id or public.has_role(v_caller, 'admin'))) then
    raise exception 'sem permissão para pesquisar estas mensagens' using errcode = '42501';
  end if;
  v_pattern := '%' || replace(replace(replace(v_term, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return query
    select m.conversation_id, m.body, m."timestamp", m.created_at
    from public.inbox_messages m
    where m.user_id = p_user_id
      and m.conversation_id is not null
      and m.body is not null
      and public.inbox_search_normalize(m.body) like v_pattern escape '\'
    order by m.created_at desc
    limit 500;
end;
$$;

revoke all on function public.search_inbox_messages(uuid, text) from public, anon;
grant execute on function public.search_inbox_messages(uuid, text) to authenticated, service_role;

notify pgrst, 'reload schema';
