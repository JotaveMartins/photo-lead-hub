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
        and academy_lessons.module = any(public.academy_modules())
    )
  );