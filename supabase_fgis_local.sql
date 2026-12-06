-- ============================================================
-- Березанское ЛПУМГ — локальный индекс поверок ФГИС Аршин
-- Вставить в Supabase → SQL Editor → Run
-- Можно запускать повторно.
-- ============================================================

-- ---------- СКАЧЕННЫЕ ФАЙЛЫ ----------
-- Храним только имя файла и дату — сам файл не хранится.
create table if not exists public.fgis_files (
  filename      text primary key,
  kind          text default 'delta',      -- delta | snapshot
  published     text default '',
  records_count int  default 0,            -- сколько совпало с нашими приборами
  total_rows    int  default 0,            -- сколько строк было в файле
  imported_at   timestamptz not null default now(),
  imported_by   text default ''
);

-- ---------- НАЙДЕННЫЕ ПОВЕРКИ ----------
-- Только те записи, которые совпали с приборами базы.
create table if not exists public.fgis_records (
  id          uuid primary key default gen_random_uuid(),
  device_id   text not null default '',
  serial      text not null default '',
  type        text default '',
  registry    text default '',
  verifier    text default '',
  date        text default '',
  valid       text default '',
  cert        text default '',
  vri_id      text default '',
  source_file text default '',
  updated_at  timestamptz not null default now()
);

create index if not exists fgis_records_device_idx on public.fgis_records (device_id);
create index if not exists fgis_records_serial_idx on public.fgis_records (serial);
create index if not exists fgis_records_source_idx on public.fgis_records (source_file);

-- ---------- ПРАВА ----------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.fgis_files   to anon, authenticated;
grant select, insert, update, delete on public.fgis_records to anon, authenticated;

alter table public.fgis_files   enable row level security;
alter table public.fgis_records enable row level security;

drop policy if exists fgis_files_all on public.fgis_files;
create policy fgis_files_all on public.fgis_files
  for all using (true) with check (true);

drop policy if exists fgis_records_all on public.fgis_records;
create policy fgis_records_all on public.fgis_records
  for all using (true) with check (true);

-- ---------- ПРОВЕРКА ----------
select 'fgis_files' as table_name, count(*) as rows from public.fgis_files
union all
select 'fgis_records', count(*) from public.fgis_records;
