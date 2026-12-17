-- Avanzo Academy no formato de área de membros: capa e ordem de cada módulo (trilha) e banner da página inicial.
-- As aulas continuam em academy_lessons; o módulo é a trilha (track) dentro de cada área (crm, growth, comercial).

create table if not exists public.academy_tracks (
  module text not null check (module in ('crm','growth','comercial')),
  name text not null check (length(trim(name)) between 1 and 120),
  cover text check (cover is null or cover ~ '^covers/[0-9a-f-]{36}\.(png|jpg|jpeg|webp)$'),
  position integer not null default 1 check (position >= 0),
  updated_at timestamptz not null default now(),
  primary key (module, name)
);

-- Linha única com as configurações visuais da Academy.
create table if not exists public.academy_settings (
  id boolean primary key default true check (id),
  banner text check (banner is null or banner ~ '^banner/[0-9a-f-]{36}\.(png|jpg|jpeg|webp)$'),
  updated_at timestamptz not null default now()
);

alter table public.academy_tracks enable row level security;
alter table public.academy_settings enable row level security;
revoke all on public.academy_tracks, public.academy_settings from anon, authenticated;
grant select, insert, update, delete on public.academy_tracks, public.academy_settings to authenticated;

-- Capas e banner são vitrine: qualquer aluno logado vê, inclusive as capas das áreas bloqueadas.
-- Só o administrador altera.
drop policy if exists read_tracks on public.academy_tracks;
create policy read_tracks on public.academy_tracks for select to authenticated
  using ((select auth.uid()) is not null);
drop policy if exists manage_tracks on public.academy_tracks;
create policy manage_tracks on public.academy_tracks for all to authenticated
  using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));
drop policy if exists read_academy_settings on public.academy_settings;
create policy read_academy_settings on public.academy_settings for select to authenticated
  using ((select auth.uid()) is not null);
drop policy if exists manage_academy_settings on public.academy_settings;
create policy manage_academy_settings on public.academy_settings for all to authenticated
  using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));

-- Bucket público só de imagens da vitrine (até 5 MB). Leitura pelo link público; gravação só do administrador.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('academy-covers', 'academy-covers', true, 5242880, array['image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;

drop policy if exists academy_covers_admin on storage.objects;
create policy academy_covers_admin on storage.objects for all to authenticated
  using (bucket_id = 'academy-covers' and public.has_role(auth.uid(),'admin'))
  with check (bucket_id = 'academy-covers' and public.has_role(auth.uid(),'admin'));

-- ============== NOVAS ÁREAS: Marketing Avançado e Gestão Financeira ==============
do $$ declare c record;
begin
  for c in select conrelid::regclass as t, conname from pg_constraint
    where contype = 'c' and conrelid in ('public.academy_lessons'::regclass, 'public.academy_students'::regclass)
      and pg_get_constraintdef(oid) like '%''comercial''%'
  loop
    execute format('alter table %s drop constraint %I', c.t, c.conname);
  end loop;
end $$;
alter table public.academy_lessons add constraint academy_lessons_module_check
  check (module in ('crm','growth','comercial','marketing','financas'));
alter table public.academy_students add constraint academy_students_modules_check
  check (modules <@ array['crm','growth','comercial','marketing','financas']);
alter table public.academy_tracks drop constraint if exists academy_tracks_module_check;
alter table public.academy_tracks add constraint academy_tracks_module_check
  check (module in ('crm','growth','comercial','marketing','financas'));

create or replace function public.academy_modules() returns text[]
language sql stable security definer set search_path = public as $$
  select case
    when status = 'admin' then array['crm','growth','comercial','marketing','financas']
    when status = 'trial' then array['crm']
    else coalesce((select modules from public.academy_students where user_id = auth.uid()), '{}')
  end from (select public.get_crm_account_access() ->> 'status' as status) a
$$;
revoke all on function public.academy_modules() from public, anon;
grant execute on function public.academy_modules() to authenticated;

-- ============== RASCUNHOS: aula cadastrada antes de ter vídeo ou PDF ==============
-- Aluno só vê aula publicada. Para publicar, a aula precisa de vídeo ou PDF.
alter table public.academy_lessons add column if not exists published boolean not null default true;
do $$ declare c record;
begin
  for c in select conname from pg_constraint
    where contype = 'c' and conrelid = 'public.academy_lessons'::regclass
      and pg_get_constraintdef(oid) like '%video_url IS NOT NULL) OR (pdf IS NOT NULL)%'
  loop
    execute format('alter table public.academy_lessons drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.academy_lessons add constraint academy_lessons_media_check
  check (not published or video_url is not null or pdf is not null);

drop policy if exists read_lessons on public.academy_lessons;
create policy read_lessons on public.academy_lessons for select to authenticated
  using (published and module = any(public.academy_modules()));

drop policy if exists academy_material on storage.objects;
create policy academy_material on storage.objects
  for select to authenticated
  using (
    bucket_id = 'academy'
    and (select auth.uid()) is not null
    and exists (
      select 1
      from public.academy_lessons
      where academy_lessons.pdf = storage.objects.name
        and academy_lessons.published
        and academy_lessons.module = any(public.academy_modules())
    )
  );

-- ============== GRADE INICIAL (mesma estrutura da Kiwify) ==============
-- Módulos e aulas entram como rascunho. O administrador coloca o vídeo ou PDF e publica.
insert into public.academy_tracks(module, name, position) values
  ('growth','Termos primordiais',1), ('growth','O que é resultado?',2), ('growth','Acompanhamento de Metas',3),
  ('growth','4 Alavancas de Crescimento',4), ('growth','CRM é obrigatório!',5),
  ('crm','Boas-vindas',1), ('crm','Vendas',2), ('crm','Clientes',3), ('crm','Financeiro',4),
  ('comercial','Treinamento Comercial',1), ('comercial','Scripts - Fotografia',2), ('comercial','Scripts - Ativação de Marca',3)
on conflict (module, name) do nothing;

insert into public.academy_lessons(module, track, title, position, section, published)
select v.module, v.track, v.title, v.position, v.section, false
from (values
  ('growth','Termos primordiais','Termos primordiais',1,null),
  ('growth','O que é resultado?','O que é resultado?',1,null),
  ('growth','Acompanhamento de Metas','Acompanhamento de Metas',1,null),
  ('growth','4 Alavancas de Crescimento','4 Alavancas de Crescimento',1,null),
  ('growth','CRM é obrigatório!','CRM é obrigatório!',1,null),
  ('crm','Boas-vindas','Início',1,'inicio'),
  ('crm','Vendas','Leads',1,'leads'),
  ('crm','Vendas','Tarefas',2,'tarefas'),
  ('crm','Vendas','Relatórios',3,'relatorios'),
  ('crm','Vendas','Inbox',4,'inbox'),
  ('crm','Clientes','Clientes',1,'clientes'),
  ('crm','Clientes','Agenda e Equipe',2,'agenda'),
  ('crm','Clientes','Serviços e Pacotes',3,'catalogo'),
  ('crm','Financeiro','Dashboard, Cobranças e Despesas',1,'financeiro'),
  ('comercial','Treinamento Comercial','Treinamento Comercial',1,null),
  ('comercial','Scripts - Fotografia','Scripts de atendimento - Fotografia',1,null),
  ('comercial','Scripts - Ativação de Marca','Scripts de atendimento - Ativação de Marca',1,null)
) as v(module, track, title, position, section)
where not exists (
  select 1 from public.academy_lessons l where l.module = v.module and l.track = v.track and l.title = v.title
);
