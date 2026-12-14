-- Avanzo Academy (aulas por módulo, trilhas e progresso individual) e aceite LGPD.
-- Substitui a migração 20261213120000_academy, que nunca foi aplicada em produção.

-- ============================== ACADEMY ==============================
create table if not exists public.academy_students (
  user_id uuid primary key references auth.users on delete cascade,
  modules text[] not null default '{}' check (modules <@ array['crm','growth','comercial']),
  project_start date
);

-- Vídeo por link externo (Panda, Vimeo ou YouTube); PDF fica no bucket privado.
create table if not exists public.academy_lessons (
  id uuid primary key default gen_random_uuid(),
  module text not null check (module in ('crm','growth','comercial')),
  title text not null check (length(trim(title)) between 1 and 180),
  description text check (description is null or length(description) <= 4000),
  section text check (section is null or length(section) <= 60),
  track text not null check (length(trim(track)) between 1 and 120),
  position integer not null default 1 check (position >= 0),
  due_days integer check (due_days between 0 and 3650),
  video_url text check (video_url is null or (video_url ~ '^https://[^\s]+$' and length(video_url) <= 600)),
  pdf text check (pdf is null or pdf like module || '/%.pdf'),
  created_at timestamptz not null default now(),
  check (video_url is not null or pdf is not null)
);
create index if not exists academy_lessons_order_idx on public.academy_lessons (module, track, position);

create table if not exists public.academy_progress (
  user_id uuid references auth.users on delete cascade default auth.uid(),
  lesson_id uuid references public.academy_lessons on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

-- Só avalia a própria identidade. Liberações manuais continuam valendo após o CRM expirar.
create or replace function public.academy_modules() returns text[]
language sql stable security definer set search_path = public as $$
  select case
    when status = 'admin' then array['crm','growth','comercial']
    when status = 'trial' then array['crm']
    else coalesce((select modules from public.academy_students where user_id = auth.uid()), '{}')
  end from (select public.get_crm_account_access() ->> 'status' as status) a
$$;
revoke all on function public.academy_modules() from public, anon;
grant execute on function public.academy_modules() to authenticated;

alter table public.academy_students enable row level security;
alter table public.academy_lessons enable row level security;
alter table public.academy_progress enable row level security;
revoke all on public.academy_students, public.academy_lessons, public.academy_progress from anon, authenticated;
grant select, insert, update, delete on public.academy_students, public.academy_lessons to authenticated;
grant select, delete, insert(lesson_id) on public.academy_progress to authenticated;

drop policy if exists manage_students on public.academy_students;
create policy manage_students on public.academy_students for all to authenticated
  using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));
drop policy if exists own_enrollment on public.academy_students;
create policy own_enrollment on public.academy_students for select to authenticated using (user_id = auth.uid());
drop policy if exists manage_lessons on public.academy_lessons;
create policy manage_lessons on public.academy_lessons for all to authenticated
  using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));
drop policy if exists read_lessons on public.academy_lessons;
create policy read_lessons on public.academy_lessons for select to authenticated
  using (module = any(public.academy_modules()));
drop policy if exists own_progress on public.academy_progress;
create policy own_progress on public.academy_progress for all to authenticated
  using (user_id = auth.uid() and exists (select from public.academy_lessons where id = lesson_id))
  with check (user_id = auth.uid() and exists (select from public.academy_lessons where id = lesson_id));

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('academy', 'academy', false, 26214400, array['application/pdf'])
on conflict (id) do nothing;

-- Mantém o bloqueio do CRM em todos os outros buckets. Aluno só lê PDF de aula que ele enxerga.
alter policy crm_active_access on storage.objects
  using (bucket_id = 'academy' or public.has_active_crm_access(auth.uid()))
  with check (bucket_id = 'academy' or public.has_active_crm_access(auth.uid()));
drop policy if exists academy_upload on storage.objects;
create policy academy_upload on storage.objects for all to authenticated
  using (bucket_id = 'academy' and public.has_role(auth.uid(),'admin'))
  with check (bucket_id = 'academy' and public.has_role(auth.uid(),'admin'));
drop policy if exists academy_material on storage.objects;
create policy academy_material on storage.objects for select to authenticated
  using (bucket_id = 'academy' and exists (
    select from public.academy_lessons where academy_lessons.pdf = storage.objects.name
  ));

-- ============================== LGPD ==============================
-- Registro imutável de aceites. Cada versão nova dos termos pede um novo aceite.
-- A autorização de uso em cases e anúncios é separada e pode ser revogada com um novo registro.
create table if not exists public.lgpd_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  terms_version text not null check (length(terms_version) between 1 and 40),
  accepted_terms boolean not null check (accepted_terms),
  marketing_consent boolean not null default false,
  user_agent text check (user_agent is null or length(user_agent) <= 500),
  accepted_at timestamptz not null default now()
);
create index if not exists lgpd_consents_user_idx on public.lgpd_consents (user_id, accepted_at desc);

alter table public.lgpd_consents enable row level security;
revoke all on public.lgpd_consents from anon, authenticated;
grant select on public.lgpd_consents to authenticated;
grant insert (terms_version, accepted_terms, marketing_consent, user_agent) on public.lgpd_consents to authenticated;

drop policy if exists lgpd_consents_read on public.lgpd_consents;
create policy lgpd_consents_read on public.lgpd_consents for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(),'admin'));
drop policy if exists lgpd_consents_insert on public.lgpd_consents;
create policy lgpd_consents_insert on public.lgpd_consents for insert to authenticated
  with check (user_id = auth.uid());
