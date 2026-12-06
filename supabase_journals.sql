-- ============================================================
-- Березанское ЛПУМГ — журналы, формуляры, проверки ФГИС
-- Вставить в Supabase → SQL Editor → Run
-- Можно запускать повторно.
-- ============================================================

-- ---------- ЖУРНАЛЫ И ФОРМУЛЯРЫ ----------
-- Учётные документы по системам: журналы ТОиППР, формуляры приборов.
create table if not exists public.journals (
  id           uuid primary key default gen_random_uuid(),
  kind         text not null default 'journal',   -- journal | formulary
  system       text not null default '',          -- СТГ-1, СТМ-10, ОГС ПГП, Пожарная сигнализация, ИТСО
  grs          text not null default '',          -- пусто = общий по всем ГРС
  title        text not null,
  file_path    text default '',                   -- путь в Storage (bucket docs)
  storage_path text default '',
  size_bytes   bigint default 0,
  mime         text default '',
  notes        text default '',
  sort_order   int  not null default 100,
  updated_at   timestamptz not null default now(),
  created_at   timestamptz not null default now()
);

create index if not exists journals_kind_idx   on public.journals (kind);
create index if not exists journals_system_idx on public.journals (system);
create index if not exists journals_grs_idx    on public.journals (grs);

-- ---------- ПРОВЕРКИ ФГИС ----------
-- Кеш результатов проверки приборов в ФГИС Аршин.
create table if not exists public.fgis_checks (
  id          uuid primary key default gen_random_uuid(),
  device_id   text not null,
  status      text not null default 'unknown',  -- ok | mismatch | notfound | error | manual
  found_type  text default '',
  found_serial text default '',
  found_owner text default '',
  found_date  text default '',
  found_valid text default '',
  found_cert  text default '',
  found_gosreestr text default '',
  message     text default '',
  checked_at  timestamptz not null default now(),
  unique (device_id)
);

create index if not exists fgis_device_idx on public.fgis_checks (device_id);

-- ---------- ПРАВА ----------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.journals    to anon, authenticated;
grant select, insert, update, delete on public.fgis_checks to anon, authenticated;

alter table public.journals    enable row level security;
alter table public.fgis_checks enable row level security;

drop policy if exists journals_all on public.journals;
create policy journals_all on public.journals
  for all using (true) with check (true);

drop policy if exists fgis_all on public.fgis_checks;
create policy fgis_all on public.fgis_checks
  for all using (true) with check (true);

-- ---------- НАЧАЛЬНЫЙ СПИСОК ЖУРНАЛОВ ----------
-- Пустые записи-заготовки: файлы подставите позже.
insert into public.journals (kind, system, grs, title, sort_order)
select v.kind, v.system, v.grs, v.title, v.ord
from (values
  ('formulary', 'СТГ-1',                '', 'Формуляр СТГ-1', 10),
  ('formulary', 'СТМ-10',               '', 'Формуляр СТМ-10', 20),
  ('formulary', 'ОГС ПГП',              '', 'Формуляр ОГС ПГП', 30),
  ('journal',   'Пожарная сигнализация', '', 'Журнал ТОиППР — Пожарная сигнализация', 40),
  ('journal',   'ИТСО',                 '', 'Журнал ТОиППР — ИТСО', 50)
) as v(kind, system, grs, title, ord)
where not exists (
  select 1 from public.journals j where j.title = v.title
);

-- ---------- ПРОВЕРКА ----------
select 'journals' as table_name, count(*) as rows from public.journals
union all
select 'fgis_checks', count(*) from public.fgis_checks;
