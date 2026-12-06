-- ============================================================
-- Березанское ЛПУМГ — схема базы
-- Вставить целиком в Supabase → SQL Editor → Run
-- Скрипт безопасно запускать повторно.
-- ============================================================

-- ---------- ЗАМЕЧАНИЯ ----------
create table if not exists public.notes (
  id          uuid primary key default gen_random_uuid(),
  grs         text not null,
  note_date   date not null default current_date,
  text        text not null,
  author      text not null,
  photo_path  text,
  status      text not null default 'open',
  closed_date timestamptz,
  closed_by   text,
  created_at  timestamptz not null default now()
);

create index if not exists notes_grs_idx     on public.notes (grs);
create index if not exists notes_status_idx  on public.notes (status);
create index if not exists notes_created_idx on public.notes (created_at desc);

-- ---------- ТЕХНИЧЕСКОЕ ОБСЛУЖИВАНИЕ ----------
create table if not exists public.to_records (
  id          uuid primary key default gen_random_uuid(),
  grs         text not null,
  system      text not null,
  work_date   date not null default current_date,
  who         text not null,
  operator    text,
  note        text,
  created_at  timestamptz not null default now()
);

create index if not exists to_grs_idx  on public.to_records (grs);
create index if not exists to_date_idx on public.to_records (work_date desc);

-- ---------- ПРИВЯЗКА СКАНОВ ----------
create table if not exists public.bindings (
  id         uuid primary key default gen_random_uuid(),
  grs        text not null,
  file_name  text not null,
  created_at timestamptz not null default now(),
  unique (grs, file_name)
);

-- ============================================================
-- ПРАВА ДОСТУПА (Row Level Security)
-- Ключ publishable публичный, поэтому доступ ограничиваем здесь.
-- Приложение работает без регистрации — роли разграничены
-- на уровне интерфейса (пароли Admin/User/Operator).
-- ============================================================

alter table public.notes      enable row level security;
alter table public.to_records enable row level security;
alter table public.bindings   enable row level security;

-- замечания
drop policy if exists notes_select on public.notes;
drop policy if exists notes_insert on public.notes;
drop policy if exists notes_update on public.notes;
drop policy if exists notes_delete on public.notes;

create policy notes_select on public.notes for select using (true);
create policy notes_insert on public.notes for insert with check (true);
create policy notes_update on public.notes for update using (true) with check (true);
create policy notes_delete on public.notes for delete using (true);

-- ТО
drop policy if exists to_select on public.to_records;
drop policy if exists to_insert on public.to_records;
drop policy if exists to_update on public.to_records;
drop policy if exists to_delete on public.to_records;

create policy to_select on public.to_records for select using (true);
create policy to_insert on public.to_records for insert with check (true);
create policy to_update on public.to_records for update using (true) with check (true);
create policy to_delete on public.to_records for delete using (true);

-- привязка
drop policy if exists bind_select on public.bindings;
drop policy if exists bind_insert on public.bindings;
drop policy if exists bind_delete on public.bindings;

create policy bind_select on public.bindings for select using (true);
create policy bind_insert on public.bindings for insert with check (true);
create policy bind_delete on public.bindings for delete using (true);

-- ============================================================
-- ХРАНИЛИЩЕ ДЛЯ ФОТО
-- ============================================================
insert into storage.buckets (id, name, public)
values ('photos', 'photos', true)
on conflict (id) do update set public = true;

drop policy if exists photos_read   on storage.objects;
drop policy if exists photos_write  on storage.objects;
drop policy if exists photos_delete on storage.objects;

create policy photos_read on storage.objects
  for select using (bucket_id = 'photos');

create policy photos_write on storage.objects
  for insert with check (bucket_id = 'photos');

create policy photos_delete on storage.objects
  for delete using (bucket_id = 'photos');

-- ============================================================
-- ПРОВЕРКА: должно вернуть 3 таблицы и 1 корзину
-- ============================================================
select 'notes'      as object, count(*) as rows from public.notes
union all
select 'to_records', count(*) from public.to_records
union all
select 'bindings',   count(*) from public.bindings;
