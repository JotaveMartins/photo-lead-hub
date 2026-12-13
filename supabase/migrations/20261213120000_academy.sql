create table public.academy_students (
  user_id uuid primary key references auth.users on delete cascade,
  modules text[] not null default '{}' check (modules <@ array['crm','growth','comercial']),
  project_start date
);

create table public.academy_lessons (
  id uuid primary key default gen_random_uuid(),
  module text not null check (module in ('crm','growth','comercial')),
  title text not null check (length(trim(title)) between 1 and 180),
  section text,
  track text not null,
  position integer not null check (position >= 0),
  due_days integer check (due_days between 0 and 3650),
  video text,
  pdf text,
  check (video is not null or pdf is not null),
  check (video is null or video like module || '/%.mp4'),
  check (pdf is null or pdf like module || '/%.pdf')
);

create table public.academy_progress (
  user_id uuid references auth.users on delete cascade default auth.uid(),
  lesson_id uuid references public.academy_lessons on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

-- Only the current identity can be evaluated. Manual grants survive CRM expiry.
create function public.academy_modules() returns text[]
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

create policy manage_students on public.academy_students for all to authenticated
  using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));
create policy own_enrollment on public.academy_students for select to authenticated using (user_id = auth.uid());
create policy manage_lessons on public.academy_lessons for all to authenticated
  using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));
create policy read_lessons on public.academy_lessons for select to authenticated
  using (module = any(public.academy_modules()));
create policy own_progress on public.academy_progress for all to authenticated
  using (user_id = auth.uid() and exists (select from public.academy_lessons where id = lesson_id));

insert into storage.buckets(id,name,public,allowed_mime_types)
values ('academy','academy',false,array['video/mp4','application/pdf']);

-- Preserve the CRM gate on every other bucket. Require a published lesson for students.
alter policy crm_active_access on storage.objects
  using (bucket_id = 'academy' or public.has_active_crm_access(auth.uid()))
  with check (bucket_id = 'academy' or public.has_active_crm_access(auth.uid()));
create policy academy_upload on storage.objects for all to authenticated
  using (bucket_id = 'academy' and public.has_role(auth.uid(),'admin'))
  with check (bucket_id = 'academy' and public.has_role(auth.uid(),'admin'));
create policy academy_material on storage.objects for select to authenticated
  using (bucket_id = 'academy' and exists (
    select from public.academy_lessons where storage.objects.name in (video,pdf)
  ));
