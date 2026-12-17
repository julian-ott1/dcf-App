-- ============================================================================
-- DCF App: GESAMT-UPDATE (Stand 17.12.2026, Version 10)
-- Enthält alle Änderungen seit dem Grundschema (schema.sql):
--   Geräte-Konten, Strafenkatalog, Namensliste, Passiv, Dart-WM/Doppel-WM,
--   Ranglisten-Historie 2025/2026, Teams + Gäste, Rechte-Stufen (Super-Admin),
--   Kasse, Titel, Profilfotos, Geburtstage, Schwarzes Brett + Abstimmung, Live-Link, Rekorde (180er, High Finish).
-- Kann gefahrlos mehrfach ausgeführt werden. Einmalige Daten-Schritte
-- (Katalog, Namensliste, Rollen) laufen nur beim ersten Mal.
-- ============================================================================

create table if not exists public.app_migrations (name text primary key, run_at timestamptz not null default now());
alter table public.app_migrations enable row level security;

-- ---------- Spalten ----------
alter table public.profiles add column if not exists is_hidden boolean not null default false;
alter table public.profiles add column if not exists is_passive boolean not null default false;
alter table public.profiles add column if not exists is_super boolean not null default false;
alter table public.profiles add column if not exists is_treasurer boolean not null default false;
alter table public.profiles add column if not exists title text;
alter table public.profiles add column if not exists avatar_url text;

alter table public.fine_catalog add column if not exists category text not null default '';
alter table public.fine_catalog add column if not exists for_all boolean not null default false;
alter table public.fine_catalog add column if not exists sort int not null default 0;

alter table public.fines add column if not exists kind text not null default 'strafe';

alter table public.events add column if not exists is_double boolean;
alter table public.events add column if not exists guests text[];
alter table public.events add column if not exists guest_places jsonb;
alter table public.events alter column title set default 'Dart-WM';
update public.events set title = 'Dart-WM' where title = 'Dartabend';

-- ---------- Neue Tabellen ----------
create table if not exists public.member_roster (
  name text primary key,
  is_admin boolean not null default false
);
alter table public.member_roster add column if not exists is_passive boolean not null default false;
alter table public.member_roster add column if not exists is_super boolean not null default false;
alter table public.member_roster add column if not exists is_treasurer boolean not null default false;
alter table public.member_roster add column if not exists title text;

create table if not exists public.cash_entries (
  id uuid primary key default gen_random_uuid(),
  date date not null default current_date,
  amount numeric(10,2) not null,
  note text not null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists public.history_stats (
  year int not null,
  name text not null,
  points int not null,
  evenings int not null,
  primary key (year, name)
);

-- Teams: alte Version (ohne Gäste) ggf. ersetzen
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'event_teams')
     and not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'event_teams' and column_name = 'guest') then
    drop table public.event_teams;
  end if;
end $$;
create table if not exists public.event_teams (
  id bigint generated always as identity primary key,
  event_id uuid not null references public.events on delete cascade,
  member_id uuid references public.profiles on delete cascade,
  guest text,
  team int not null,
  check ((member_id is null) <> (guest is null))
);

-- ---------- Funktionen ----------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.is_super() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_super from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.is_treasurer() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_treasurer from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.protect_admin_flag() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.is_admin is distinct from old.is_admin
      or new.is_super is distinct from old.is_super
      or new.is_hidden is distinct from old.is_hidden
      or new.is_passive is distinct from old.is_passive
      or new.is_treasurer is distinct from old.is_treasurer
      or new.title is distinct from old.title)
     and auth.uid() is not null  -- SQL Editor / Server darf immer
     and not public.is_super() then
    raise exception 'Nur Super-Admins dürfen das ändern';
  end if;
  return new;
end;
$$;

-- Geburtstag
alter table public.profiles add column if not exists birthday date;
alter table public.member_roster add column if not exists birthday date;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  code text;
  r public.member_roster%rowtype;
  bday date;
  first_user boolean := not exists (select 1 from public.profiles);
begin
  select invite_code into code from public.settings where id = 1;
  if coalesce(new.raw_user_meta_data->>'invite', '') <> code then
    raise exception 'Einladung ungültig';
  end if;
  select * into r from public.member_roster
   where lower(name) = lower(trim(coalesce(new.raw_user_meta_data->>'name', '')));
  if not found and not first_user then
    raise exception 'Name steht nicht auf der Mitgliederliste';
  end if;
  bday := coalesce(nullif(new.raw_user_meta_data->>'birthday', '')::date, r.birthday);
  if bday is null and not first_user then
    raise exception 'Bitte Geburtstag angeben';
  end if;
  insert into public.profiles (id, name, is_admin, is_super, is_passive, is_treasurer, title, birthday)
  values (new.id,
          coalesce(r.name, new.raw_user_meta_data->>'name', 'Mitglied'),
          coalesce(r.is_admin, false) or first_user,
          coalesce(r.is_super, false) or first_user,
          coalesce(r.is_passive, false),
          coalesce(r.is_treasurer, false),
          r.title,
          bday);
  return new;
end;
$$;

-- ---------- Rechte (Row Level Security) ----------
alter table public.member_roster enable row level security;
alter table public.history_stats enable row level security;
alter table public.event_teams enable row level security;
alter table public.cash_entries enable row level security;
drop policy if exists "lesen" on public.cash_entries;
drop policy if exists "schatzmeister" on public.cash_entries;
create policy "lesen" on public.cash_entries for select to authenticated using (true);
create policy "schatzmeister" on public.cash_entries for all to authenticated using (public.is_treasurer()) with check (public.is_treasurer());

do $$
declare t text;
begin
  foreach t in array array['settings','events','fine_catalog','placements','member_roster','history_stats','event_teams','fines'] loop
    execute format('drop policy if exists "admin" on public.%I', t);
    execute format('drop policy if exists "super" on public.%I', t);
  end loop;
  foreach t in array array['member_roster','history_stats','event_teams'] loop
    execute format('drop policy if exists "lesen" on public.%I', t);
    execute format('create policy "lesen" on public.%I for select to authenticated using (true)', t);
  end loop;
  foreach t in array array['events','fine_catalog','placements','member_roster','history_stats','event_teams'] loop
    execute format('create policy "super" on public.%I for all to authenticated using (public.is_super()) with check (public.is_super())', t);
  end loop;
end $$;

-- Strafen: Super-Admin vergibt und löscht, nur der Schatzmeister markiert als bezahlt
drop policy if exists "super vergeben" on public.fines;
drop policy if exists "super loeschen" on public.fines;
drop policy if exists "schatzmeister" on public.fines;
create policy "super vergeben" on public.fines for insert to authenticated with check (public.is_super());
create policy "super loeschen" on public.fines for delete to authenticated using (public.is_super());
create policy "schatzmeister" on public.fines for update to authenticated using (public.is_treasurer()) with check (public.is_treasurer());

create policy "super" on public.settings for update to authenticated using (public.is_super());

drop policy if exists "eigenes profil oder admin" on public.profiles;
create policy "eigenes profil oder admin" on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_super()) with check (id = auth.uid() or public.is_super());

drop policy if exists "eigene zusage" on public.attendance;
create policy "eigene zusage" on public.attendance for all to authenticated
  using (member_id = auth.uid() or public.is_super()) with check (member_id = auth.uid() or public.is_super());

-- Admins (nicht Super): nur Strafen an offenen Abenden vergeben (Löschen und bezahlt nur Super-Admin)
drop policy if exists "admin vergeben" on public.fines;
drop policy if exists "admin loeschen" on public.fines;
create policy "admin vergeben" on public.fines for insert to authenticated with check (
  public.is_admin() and exists (select 1 from public.events e where e.id = event_id and e.status <> 'geschlossen'));

-- ---------- Einmalige Daten ----------
do $$
begin
  -- Strafenkatalog DCF
  if not exists (select 1 from public.app_migrations where name = 'katalog') then
    if not exists (select 1 from public.fine_catalog where category <> '') then
      delete from public.fine_catalog;
      insert into public.fine_catalog (name, amount, category, for_all, sort) values
        ('Fehlende Anwesenheit im Spiel (je 5 Min.)', 1.50, 'Im Spiel', false, 1),
        ('Unter 10 Würfe (außer Checkout-Bereich)',   1.50, 'Im Spiel', false, 2),
        ('Pfeil in der Wand',                         1.50, 'Im Spiel', false, 3),
        ('Pfeil fällt auf den Boden',                 1.50, 'Im Spiel', false, 4),
        ('Falsches Ausbullen (außerhalb Triplekreis)',1.50, 'Im Spiel', false, 5),
        ('Bullseye beim Ausbullen',                   1.50, 'Im Spiel', false, 6),
        ('180 geworfen',                              4.50, 'Von allen getragen', true, 7),
        ('High Finish geworfen',                      1.50, 'Von allen getragen', true, 8),
        ('Erster Klogang',                            1.50, 'Außerhalb des Spiels', false, 9),
        ('Zu spätes Erscheinen',                      5.00, 'Außerhalb des Spiels', false, 10),
        ('Je weitere 15 Min. Verspätung',             1.50, 'Außerhalb des Spiels', false, 11),
        ('Verlassen nach Gruppenphase',              20.00, 'Außerhalb des Spiels', false, 12),
        ('Verlassen nach Viertelfinale',             15.00, 'Außerhalb des Spiels', false, 13),
        ('Verlassen nach Halbfinale',                10.00, 'Außerhalb des Spiels', false, 14),
        ('Absage ohne Ankündigung',                  50.00, 'Außerhalb des Spiels', false, 15),
        ('Trikot vergessen',                         20.00, 'Außerhalb des Spiels', false, 16),
        ('Wanderpokal vergessen',                    50.00, 'Außerhalb des Spiels', false, 17);
    end if;
    insert into public.app_migrations (name) values ('katalog');
  end if;

  -- Namensliste mit Rollen
  if not exists (select 1 from public.app_migrations where name = 'namensliste') then
    insert into public.member_roster (name, is_admin, is_super, is_passive) values
      ('Otto', true, true, false), ('Tablet', true, true, false),
      ('Marlon', true, false, false), ('Jan', true, false, false), ('Nico', true, false, false), ('Tobi', true, false, false),
      ('Max', false, false, false), ('Lutz', false, false, false), ('Christopher', false, false, false), ('Herres', false, false, false),
      ('Leon', false, false, false), ('Jakob', false, false, true), ('Florian', false, false, false), ('Marcel', false, false, false),
      ('Miles', false, false, false), ('Fabio', false, false, true), ('Waldi', false, false, false), ('Alexander', false, false, false),
      ('Linus', false, false, false)
    on conflict (name) do update set is_admin = excluded.is_admin, is_super = excluded.is_super, is_passive = excluded.is_passive;
    -- bereits registrierte Konten angleichen
    update public.profiles p set is_admin = r.is_admin or p.is_admin, is_super = r.is_super, is_passive = r.is_passive
      from public.member_roster r where lower(r.name) = lower(p.name);
    insert into public.app_migrations (name) values ('namensliste');
  end if;

  -- Titel und Schatzmeister (nur wo noch kein Titel gesetzt ist)
  update public.member_roster set is_treasurer = true where name = 'Otto' and not exists (select 1 from public.app_migrations where name = 'titel');
  update public.profiles set is_treasurer = true where lower(name) = 'otto' and not exists (select 1 from public.app_migrations where name = 'titel');
  update public.member_roster set title = 'Schatzmeister' where name = 'Otto' and title is null;
  update public.member_roster set title = 'El Presidente' where name = 'Waldi' and title is null;
  update public.profiles set title = 'Schatzmeister' where lower(name) = 'otto' and title is null;
  update public.profiles set title = 'El Presidente' where lower(name) in ('waldi', 'waldemar') and title is null;
  insert into public.app_migrations (name) values ('titel') on conflict do nothing;

  -- Kassen-Übertrag
  if not exists (select 1 from public.app_migrations where name = 'uebertrag') then
    insert into public.cash_entries (date, amount, note) values ('2026-12-31', 2127.07, 'Übertrag Kassenstand 2026');
    insert into public.app_migrations (name) values ('uebertrag');
  end if;
end $$;

-- Bekannte Geburtstage (nur wo noch keiner eingetragen ist)
update public.profiles p set birthday = b.d::date
  from (values ('otto', '1998-08-01'), ('jan', '1998-08-31'), ('linus', '1999-10-05'), ('nico', '1998-03-07'), ('paniek', '1998-03-07'), ('nico staniek', '1998-03-07')) b(n, d)
 where lower(p.name) = b.n and p.birthday is null;
update public.member_roster r set birthday = b.d::date
  from (values ('otto', '1998-08-01'), ('jan', '1998-08-31'), ('linus', '1999-10-05'), ('nico', '1998-03-07'), ('paniek', '1998-03-07'), ('nico staniek', '1998-03-07')) b(n, d)
 where lower(r.name) = b.n and r.birthday is null;

-- Ranglisten-Stand vor der App (darf jedes Mal aktualisiert werden)
insert into public.history_stats (year, name, points, evenings) values
  (2026, 'Tobi', 164, 12), (2026, 'Jan', 145, 12), (2026, 'Lutz', 136, 12), (2026, 'Marcel', 122, 9),
  (2026, 'Linus', 108, 12), (2026, 'Marlon', 107, 10), (2026, 'Alexander', 103, 9), (2026, 'Nico', 92, 9),
  (2026, 'Otto', 80, 8), (2026, 'Herres', 69, 6), (2026, 'Waldi', 67, 7), (2026, 'Miles', 65, 7),
  (2026, 'Christopher', 57, 7), (2026, 'Florian', 35, 5), (2026, 'Max', 32, 3), (2026, 'Leon', 29, 3),
  (2026, 'Cederik', 0, 1), (2026, 'Fabio', 0, 1),
  (2025, 'Jan', 136, 8), (2025, 'Alexander', 133, 6), (2025, 'Tobi', 130, 7), (2025, 'Linus', 114, 8),
  (2025, 'Otto', 112, 8), (2025, 'Lutz', 97, 6), (2025, 'Marlon', 95, 7), (2025, 'Waldi', 90, 8),
  (2025, 'Nico', 88, 8), (2025, 'Florian', 74, 5), (2025, 'Herres', 67, 5), (2025, 'Max', 63, 5),
  (2025, 'Miles', 62, 5), (2025, 'Christopher', 55, 5), (2025, 'Leon', 54, 5), (2025, 'Jakob', 25, 2),
  (2025, 'Fabio', 8, 1), (2025, 'Cederik', 5, 2)
on conflict (year, name) do update set points = excluded.points, evenings = excluded.evenings;

-- ---------- Profilfotos (Supabase Storage) ----------
insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true)
on conflict (id) do update set public = true;
drop policy if exists "dcf avatar hochladen" on storage.objects;
drop policy if exists "dcf avatar aendern" on storage.objects;
drop policy if exists "dcf avatar loeschen" on storage.objects;
drop policy if exists "dcf avatar lesen" on storage.objects;
-- Lesen wird beim Ersetzen (upsert) gebraucht, sonst Fehler „violates row-level security policy“
create policy "dcf avatar lesen" on storage.objects for select to public
  using (bucket_id = 'avatars');
create policy "dcf avatar hochladen" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and name = auth.uid()::text || '.jpg');
create policy "dcf avatar aendern" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and name = auth.uid()::text || '.jpg');
create policy "dcf avatar loeschen" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and name = auth.uid()::text || '.jpg');

-- ---------- Schwarzes Brett ----------
create table if not exists public.board_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references public.profiles on delete cascade,
  text text not null check (length(trim(text)) between 1 and 500),
  created_at timestamptz not null default now()
);
alter table public.board_posts enable row level security;
drop policy if exists "lesen" on public.board_posts;
drop policy if exists "schreiben" on public.board_posts;
drop policy if exists "loeschen" on public.board_posts;
create policy "lesen" on public.board_posts for select to authenticated using (true);
create policy "schreiben" on public.board_posts for insert to authenticated with check (author_id = auth.uid());
-- eigene Notizen löschen; Admins dürfen alle löschen (z. B. unangemessene)
create policy "loeschen" on public.board_posts for delete to authenticated using (author_id = auth.uid() or public.is_admin());

-- ---------- Abstimmung „Spieler der WM“ (anonym, bis 2 Tage nach Abschluss) ----------
alter table public.events add column if not exists closed_at timestamptz;
update public.events set closed_at = (date + time) at time zone 'Europe/Berlin' where status = 'geschlossen' and closed_at is null;

create or replace function public.set_closed_at() returns trigger
language plpgsql as $$
begin
  if new.status = 'geschlossen' and old.status is distinct from 'geschlossen' then
    new.closed_at := now();
  elsif new.status <> 'geschlossen' then
    new.closed_at := null;
  end if;
  return new;
end;
$$;
drop trigger if exists events_closed_at on public.events;
create trigger events_closed_at before update of status on public.events
  for each row execute function public.set_closed_at();

create table if not exists public.wm_votes (
  event_id uuid not null references public.events on delete cascade,
  voter_id uuid not null default auth.uid() references public.profiles on delete cascade,
  member_id uuid not null references public.profiles on delete cascade,
  primary key (event_id, voter_id)
);
alter table public.wm_votes enable row level security;

create or replace function public.vote_open(ev uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.events e
                  where e.id = ev and e.status = 'geschlossen'
                    and now() < coalesce(e.closed_at, (e.date + e.time) at time zone 'Europe/Berlin') + interval '2 days');
$$;

drop policy if exists "eigene stimme lesen" on public.wm_votes;
drop policy if exists "abstimmen" on public.wm_votes;
drop policy if exists "stimme aendern" on public.wm_votes;
-- jeder sieht nur seine eigene Stimme (anonym)
create policy "eigene stimme lesen" on public.wm_votes for select to authenticated using (voter_id = auth.uid());
create policy "abstimmen" on public.wm_votes for insert to authenticated
  with check (voter_id = auth.uid() and member_id <> auth.uid() and public.vote_open(event_id));
create policy "stimme aendern" on public.wm_votes for update to authenticated
  using (voter_id = auth.uid() and public.vote_open(event_id))
  with check (voter_id = auth.uid() and member_id <> auth.uid() and public.vote_open(event_id));

-- Ergebnis nur als Summe und erst nach Ende der Abstimmung
create or replace function public.get_vote_results()
returns table (event_id uuid, member_id uuid, votes bigint)
language sql stable security definer set search_path = public as $$
  select v.event_id, v.member_id, count(*) from public.wm_votes v
   where not public.vote_open(v.event_id)
   group by v.event_id, v.member_id;
$$;
revoke all on function public.get_vote_results() from public, anon;
grant execute on function public.get_vote_results() to authenticated;

-- ---------- Live-Link (z. B. 3K-Darts-Liveticker) ----------
alter table public.events add column if not exists live_url text;
-- alle Admins dürfen den Link setzen (sonst ändern nur Super-Admins Termine)
create or replace function public.set_live_url(ev uuid, url text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Nur Admins dürfen den Live-Link setzen'; end if;
  if nullif(trim(url), '') is not null and trim(url) !~* '^https://\S+$' then raise exception 'Link muss mit https:// beginnen'; end if;
  update public.events set live_url = nullif(trim(url), '') where id = ev;
end;
$$;
revoke all on function public.set_live_url(uuid, text) from public, anon;
grant execute on function public.set_live_url(uuid, text) to authenticated;

-- ---------- Rekorde: 180er und High Finishes ----------
create table if not exists public.throws (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events on delete cascade,
  member_id uuid not null references public.profiles on delete cascade,
  kind text not null check (kind in ('180', 'hf')),
  score int check (score is null or score between 2 and 170),
  created_at timestamptz not null default now()
);
alter table public.throws enable row level security;
drop policy if exists "lesen" on public.throws;
drop policy if exists "admin eintragen" on public.throws;
drop policy if exists "super" on public.throws;
create policy "lesen" on public.throws for select to authenticated using (true);
-- Admins tragen am offenen Abend ein (wie Strafen), Super-Admins dürfen alles (auch löschen)
create policy "admin eintragen" on public.throws for insert to authenticated with check (
  public.is_admin() and exists (select 1 from public.events e where e.id = event_id and e.status <> 'geschlossen'));
create policy "super" on public.throws for all to authenticated using (public.is_super()) with check (public.is_super());

select 'Update erfolgreich ✔' as ergebnis;
