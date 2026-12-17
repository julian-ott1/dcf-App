-- DCF Web-App: Datenbank-Schema für Supabase
-- Einmal komplett im Supabase SQL Editor ausführen.

create extension if not exists pgcrypto;

-- Mitglieder (1:1 zu den Supabase-Logins)
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null,
  is_admin boolean not null default false,
  is_hidden boolean not null default false, -- Geräte-Konto (Tablet)
  created_at timestamptz not null default now()
);

create table public.settings (
  id int primary key default 1 check (id = 1),
  paypal_me text not null default '',
  invite_code text not null default encode(gen_random_bytes(6), 'hex')
);
insert into public.settings (id) values (1);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  time time not null default '16:00',
  title text not null default 'Dartabend',
  status text not null default 'geplant' check (status in ('geplant','laufend','geschlossen'))
);

create table public.attendance (
  event_id uuid references public.events on delete cascade,
  member_id uuid references public.profiles on delete cascade,
  status text not null check (status in ('dabei','abgesagt')),
  primary key (event_id, member_id)
);

create table public.fine_catalog (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  amount numeric(8,2) not null check (amount >= 0),
  active boolean not null default true,
  category text not null default '',
  for_all boolean not null default false,
  sort int not null default 0
);

create table public.fines (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events on delete cascade,
  member_id uuid not null references public.profiles on delete cascade,
  name text not null,
  amount numeric(8,2) not null,
  paid boolean not null default false,
  kind text not null default 'strafe' check (kind in ('strafe','platz')),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

create table public.placements (
  event_id uuid references public.events on delete cascade,
  member_id uuid references public.profiles on delete cascade,
  place int not null check (place between 1 and 99),
  primary key (event_id, member_id)
);

-- Hilfsfunktion: ist der angemeldete Nutzer Admin?
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

-- Registrierung: nur mit gültigem Einladungscode. Der allererste Nutzer wird Admin.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  code text;
begin
  select invite_code into code from public.settings where id = 1;
  if coalesce(new.raw_user_meta_data->>'invite', '') <> code then
    raise exception 'Einladung ungültig';
  end if;
  insert into public.profiles (id, name, is_admin)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', 'Mitglied'),
          not exists (select 1 from public.profiles));
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Mitglieder dürfen sich nicht selbst zum Admin machen
create or replace function public.protect_admin_flag() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.is_admin is distinct from old.is_admin or new.is_hidden is distinct from old.is_hidden)
     and not public.is_admin() then
    raise exception 'Nur Admins dürfen Rechte ändern';
  end if;
  return new;
end;
$$;
create trigger profiles_protect_admin before update on public.profiles
  for each row execute function public.protect_admin_flag();

-- Row Level Security
alter table public.profiles enable row level security;
alter table public.settings enable row level security;
alter table public.events enable row level security;
alter table public.attendance enable row level security;
alter table public.fine_catalog enable row level security;
alter table public.fines enable row level security;
alter table public.placements enable row level security;

create policy "lesen" on public.profiles for select to authenticated using (true);
create policy "eigenes profil oder admin" on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

-- Einladungscode nur für Admins sichtbar; PayPal-Name für alle
create policy "lesen" on public.settings for select to authenticated using (true);
create policy "admin" on public.settings for update to authenticated using (public.is_admin());
revoke select on public.settings from authenticated;
grant select (id, paypal_me) on public.settings to authenticated;
create or replace function public.get_settings() returns table (paypal_me text, invite_code text)
language sql stable security definer set search_path = public as $$
  select paypal_me, case when public.is_admin() then invite_code else '' end from public.settings where id = 1;
$$;

create policy "lesen" on public.events for select to authenticated using (true);
create policy "admin" on public.events for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "lesen" on public.attendance for select to authenticated using (true);
create policy "eigene zusage" on public.attendance for all to authenticated
  using (member_id = auth.uid() or public.is_admin()) with check (member_id = auth.uid() or public.is_admin());

create policy "lesen" on public.fine_catalog for select to authenticated using (true);
create policy "admin" on public.fine_catalog for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Strafen sind für Mitglieder erst sichtbar, wenn der Abend geschlossen ist
create policy "lesen" on public.fines for select to authenticated using (
  public.is_admin() or exists (select 1 from public.events e where e.id = event_id and e.status = 'geschlossen'));
create policy "admin" on public.fines for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "lesen" on public.placements for select to authenticated using (true);
create policy "admin" on public.placements for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Feste Termine: Samstage im 4-Wochen-Rhythmus ab 02.01.2027 (13 Termine = ganzes Jahr 2027)
insert into public.events (date, time)
select d::date, '16:00' from generate_series('2027-01-02'::date, '2027-12-31'::date, interval '28 days') d;

-- Strafenkatalog: siehe migration-2026-12-17-strafenkatalog.sql (ab "delete from")
-- Namensliste + Registrierungsregel: siehe migration-2026-12-17-namensliste.sql
-- Geräte-Konten: siehe migration-2026-12-17-geraete-konten.sql
-- Passiv-Status: siehe migration-2026-12-17-passiv.sql
-- Dart-WM/Doppel-WM/Historie: siehe migration-2026-12-17-dart-wm-historie.sql
-- Doppel-Teams: siehe migration-2026-12-17-doppel-teams.sql
-- Gäste + Teams mit Gästen: siehe migration-2026-12-17-gaeste.sql (ersetzt doppel-teams)
