-- ============================================================
-- Березанское ЛПУМГ — выдача прав доступа
-- Вставить в Supabase → SQL Editor → Run
-- Нужен после создания таблиц: таблицы есть, но роль anon
-- (публичный ключ сайта) не имеет к ним доступа.
-- ============================================================

-- ---------- ПРАВА НА ТАБЛИЦЫ ----------
grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on public.notes      to anon, authenticated;
grant select, insert, update, delete on public.to_records to anon, authenticated;
grant select, insert, update, delete on public.bindings   to anon, authenticated;

-- последовательности (на случай если появятся serial-колонки)
grant usage, select on all sequences in schema public to anon, authenticated;

-- ---------- ПРАВА НА ХРАНИЛИЩЕ ----------
-- создаём корзину для фото, если её ещё нет
insert into storage.buckets (id, name, public)
values ('photos', 'photos', true)
on conflict (id) do update set public = true;

-- права на объекты хранилища
grant usage on schema storage to anon, authenticated;
grant select, insert, update, delete on storage.objects to anon, authenticated;

-- политики доступа к файлам
drop policy if exists photos_read   on storage.objects;
drop policy if exists photos_write  on storage.objects;
drop policy if exists photos_update on storage.objects;
drop policy if exists photos_delete on storage.objects;

create policy photos_read on storage.objects
  for select using (bucket_id = 'photos');

create policy photos_write on storage.objects
  for insert with check (bucket_id = 'photos');

create policy photos_update on storage.objects
  for update using (bucket_id = 'photos') with check (bucket_id = 'photos');

create policy photos_delete on storage.objects
  for delete using (bucket_id = 'photos');

-- ---------- ПОЛИТИКИ НА ТАБЛИЦЫ ----------
alter table public.notes      enable row level security;
alter table public.to_records enable row level security;
alter table public.bindings   enable row level security;

drop policy if exists notes_select on public.notes;
drop policy if exists notes_insert on public.notes;
drop policy if exists notes_update on public.notes;
drop policy if exists notes_delete on public.notes;

create policy notes_select on public.notes for select using (true);
create policy notes_insert on public.notes for insert with check (true);
create policy notes_update on public.notes for update using (true) with check (true);
create policy notes_delete on public.notes for delete using (true);

drop policy if exists to_select on public.to_records;
drop policy if exists to_insert on public.to_records;
drop policy if exists to_update on public.to_records;
drop policy if exists to_delete on public.to_records;

create policy to_select on public.to_records for select using (true);
create policy to_insert on public.to_records for insert with check (true);
create policy to_update on public.to_records for update using (true) with check (true);
create policy to_delete on public.to_records for delete using (true);

drop policy if exists bind_select on public.bindings;
drop policy if exists bind_insert on public.bindings;
drop policy if exists bind_delete on public.bindings;

create policy bind_select on public.bindings for select using (true);
create policy bind_insert on public.bindings for insert with check (true);
create policy bind_delete on public.bindings for delete using (true);

-- ---------- ПРОВЕРКА ----------
select 'notes' as table_name, count(*) as rows from public.notes
union all
select 'to_records', count(*) from public.to_records
union all
select 'bindings', count(*) from public.bindings;

select id, name, public from storage.buckets where id = 'photos';
