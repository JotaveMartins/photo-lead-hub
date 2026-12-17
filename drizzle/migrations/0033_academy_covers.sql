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
