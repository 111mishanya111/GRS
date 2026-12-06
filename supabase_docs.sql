-- ============================================================
-- Березанское ЛПУМГ — локальная папка, синхронизация, бэкап
-- Вставить в Supabase → SQL Editor → Run
-- Скрипт можно запускать повторно.
-- ============================================================

-- ---------- ДОКУМЕНТЫ ----------
-- Манифест файлов, загруженных с локальной папки администратора.
-- Сами файлы лежат в Storage (корзина docs).
create table if not exists public.documents (
  id           uuid primary key default gen_random_uuid(),
  path         text not null,                 -- "instructions/UFG.pdf"
  folder       text not null,                 -- "instructions"
  name         text not null,                 -- "UFG.pdf"
  size_bytes   bigint,
  mime         text,
  hash         text,                          -- SHA-256 содержимого
  storage_path text not null,                 -- путь в корзине docs
  updated_at   timestamptz not null default now(),
  unique (path)
);

create index if not exists documents_folder_idx on public.documents (folder);
create index if not exists documents_path_idx   on public.documents (path);

-- ---------- БЭКАПЫ ----------
-- Снимок состояния сайта: документы + замечания + ТО + привязки.
create table if not exists public.backups (
  id          uuid primary key default gen_random_uuid(),
  label       text not null default '',
  kind        text not null default 'manual',  -- manual | auto
  payload     jsonb not null,                  -- полный снимок
  files_count int  not null default 0,
  size_bytes  bigint not null default 0,
  created_at  timestamptz not null default now()
);

create index if not exists backups_created_idx on public.backups (created_at desc);

-- ---------- ПРАВА ----------
grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on public.documents to anon, authenticated;
grant select, insert, update, delete on public.backups   to anon, authenticated;

alter table public.documents enable row level security;
alter table public.backups   enable row level security;

drop policy if exists documents_all on public.documents;
create policy documents_all on public.documents
  for all using (true) with check (true);

drop policy if exists backups_all on public.backups;
create policy backups_all on public.backups
  for all using (true) with check (true);

-- ---------- ХРАНИЛИЩЕ ДЛЯ ДОКУМЕНТОВ ----------
insert into storage.buckets (id, name, public)
values ('docs', 'docs', true)
on conflict (id) do update set public = true;

grant usage on schema storage to anon, authenticated;
grant select, insert, update, delete on storage.objects to anon, authenticated;

drop policy if exists docs_read   on storage.objects;
drop policy if exists docs_write  on storage.objects;
drop policy if exists docs_update on storage.objects;
drop policy if exists docs_delete on storage.objects;

create policy docs_read on storage.objects
  for select using (bucket_id = 'docs');

create policy docs_write on storage.objects
  for insert with check (bucket_id = 'docs');

create policy docs_update on storage.objects
  for update using (bucket_id = 'docs') with check (bucket_id = 'docs');

create policy docs_delete on storage.objects
  for delete using (bucket_id = 'docs');

-- ---------- ПРОВЕРКА ----------
select 'documents' as table_name, count(*) as rows from public.documents
union all
select 'backups', count(*) from public.backups;

select id, name, public from storage.buckets where id in ('docs', 'photos');
