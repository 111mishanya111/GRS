-- ============================================================
-- Березанское ЛПУМГ — редактирование приборов и документов
-- Вставить в Supabase → SQL Editor → Run
-- Можно запускать повторно.
-- ============================================================

-- ---------- ПРИБОРЫ (поверка) ----------
-- Таблица перекрывает data.json: если запись есть здесь —
-- она показывается на сайте, иначе берётся из data.json.
create table if not exists public.devices (
  id           text primary key,          -- стабильный ID для QR
  name         text not null default '',
  serial       text default '',
  type         text default '',
  resp         text default '',
  comment      text default '',
  object       text default '',
  grs          text default '',
  gosreestr    text default '',
  date         text default '',
  valid        text default '',
  cert         text default '',
  card         text default '',
  card_reestr  text default '',
  match        text default '',
  card_type    text default '',
  verifier     text default '',
  owner        text default '',
  year         text default '',
  note         text default '',
  deleted      boolean not null default false,
  edited       boolean not null default true,   -- true = создан/изменён на сайте
  updated_at   timestamptz not null default now()
);

create index if not exists devices_grs_idx    on public.devices (grs);
create index if not exists devices_serial_idx on public.devices (serial);

-- ---------- ПРАВА ----------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.devices to anon, authenticated;

alter table public.devices enable row level security;

drop policy if exists devices_all on public.devices;
create policy devices_all on public.devices
  for all using (true) with check (true);

-- ---------- ПРОВЕРКА ----------
select 'devices' as table_name, count(*) as rows from public.devices;
