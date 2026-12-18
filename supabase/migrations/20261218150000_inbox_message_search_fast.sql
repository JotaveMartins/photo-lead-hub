-- Busca do Inbox mais rápida: a versão 0036 chamava inbox_search_normalize
-- linha a linha (a função tinha search_path fixo e não era embutida na consulta),
-- 4,9 s na conta do Igor. Com a normalização direto na consulta: cerca de 0,3 s.

-- Sem "set search_path": assim o banco embute a função na consulta.
-- Só usa funções do sistema (lower, translate, coalesce).
create or replace function public.inbox_search_normalize(p_text text)
returns text
language sql immutable parallel safe
as $$
  select pg_catalog.translate(pg_catalog.lower(coalesce(p_text, '')),
    'áàâãäåéèêëíìîïóòôõöúùûüçñ',
    'aaaaaaeeeeiiiiooooouuuucn');
$$;

-- Mesmas regras de acesso da 0036; a comparação usa translate direto em cada mensagem.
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
      and translate(lower(m.body),
            'áàâãäåéèêëíìîïóòôõöúùûüçñ',
            'aaaaaaeeeeiiiiooooouuuucn') like v_pattern escape '\'
    order by m.created_at desc
    limit 500;
end;
$$;

revoke all on function public.search_inbox_messages(uuid, text) from public, anon;
grant execute on function public.search_inbox_messages(uuid, text) to authenticated, service_role;

notify pgrst, 'reload schema';
