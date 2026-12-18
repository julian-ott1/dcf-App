-- ============================================================================
-- DCF App: GESAMT-UPDATE (Stand 17.12.2026, Version 14)
-- Enthält alle Änderungen seit dem Grundschema (schema.sql):
--   Geräte-Konten, Strafenkatalog, Namensliste, Passiv, Dart-WM/Doppel-WM,
--   Ranglisten-Historie 2025/2026, Teams + Gäste, Rechte-Stufen (Super-Admin),
--   Kasse, Titel, Profilfotos, Geburtstage, Schwarzes Brett + Abstimmung, Live-Link, Rekorde (180er, High Finish),
--   Punkte je WM 2020–2024, Abwesenheits-Strafe, Löschrecht für Strafen.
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
alter table public.profiles add column if not exists can_delete_fines boolean not null default false;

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
alter table public.member_roster add column if not exists can_delete_fines boolean not null default false;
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
      or new.title is distinct from old.title
      or new.can_delete_fines is distinct from old.can_delete_fines)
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
  insert into public.profiles (id, name, is_admin, is_super, is_passive, is_treasurer, title, birthday, can_delete_fines)
  values (new.id,
          coalesce(r.name, new.raw_user_meta_data->>'name', 'Mitglied'),
          coalesce(r.is_admin, false) or first_user,
          coalesce(r.is_super, false) or first_user,
          coalesce(r.is_passive, false),
          coalesce(r.is_treasurer, false),
          r.title,
          bday,
          coalesce(r.can_delete_fines, false));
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

-- ---------- Punkte je WM aus der Zeit vor der App (2021–2024) ----------
create table if not exists public.history_wm (
  year int not null,
  wm int not null,
  name text not null,
  points int not null default 0,
  primary key (year, wm, name)
);
alter table public.history_wm enable row level security;
drop policy if exists "lesen" on public.history_wm;
drop policy if exists "super" on public.history_wm;
create policy "lesen" on public.history_wm for select to authenticated using (true);
create policy "super" on public.history_wm for all to authenticated using (public.is_super()) with check (public.is_super());

insert into public.history_wm (year, wm, name, points) values
  (2021, 1, 'Tobi', 18),
  (2021, 2, 'Tobi', 16),
  (2021, 3, 'Tobi', 25),
  (2021, 4, 'Tobi', 25),
  (2021, 5, 'Tobi', 15),
  (2021, 6, 'Tobi', 25),
  (2021, 7, 'Tobi', 25),
  (2021, 1, 'Florian', 20),
  (2021, 2, 'Florian', 15),
  (2021, 3, 'Florian', 10),
  (2021, 4, 'Florian', 16),
  (2021, 5, 'Florian', 0),
  (2021, 6, 'Florian', 16),
  (2021, 7, 'Florian', 18),
  (2021, 1, 'Linus', 16),
  (2021, 2, 'Linus', 12),
  (2021, 3, 'Linus', 12),
  (2021, 4, 'Linus', 12),
  (2021, 5, 'Linus', 13),
  (2021, 6, 'Linus', 15),
  (2021, 7, 'Linus', 8),
  (2021, 1, 'Otto', 6),
  (2021, 2, 'Otto', 14),
  (2021, 3, 'Otto', 0),
  (2021, 4, 'Otto', 15),
  (2021, 5, 'Otto', 18),
  (2021, 6, 'Otto', 20),
  (2021, 7, 'Otto', 13),
  (2021, 1, 'Fabio', 9),
  (2021, 2, 'Fabio', 20),
  (2021, 3, 'Fabio', 13),
  (2021, 4, 'Fabio', 14),
  (2021, 5, 'Fabio', 0),
  (2021, 6, 'Fabio', 0),
  (2021, 7, 'Fabio', 16),
  (2021, 1, 'Jakob', 25),
  (2021, 2, 'Jakob', 25),
  (2021, 3, 'Jakob', 14),
  (2021, 4, 'Jakob', 6),
  (2021, 5, 'Jakob', 0),
  (2021, 6, 'Jakob', 0),
  (2021, 7, 'Jakob', 0),
  (2021, 1, 'Timo', 4),
  (2021, 2, 'Timo', 0),
  (2021, 3, 'Timo', 16),
  (2021, 4, 'Timo', 18),
  (2021, 5, 'Timo', 0),
  (2021, 6, 'Timo', 12),
  (2021, 7, 'Timo', 20),
  (2021, 1, 'Jan', 8),
  (2021, 2, 'Jan', 0),
  (2021, 3, 'Jan', 15),
  (2021, 4, 'Jan', 9),
  (2021, 5, 'Jan', 12),
  (2021, 6, 'Jan', 8),
  (2021, 7, 'Jan', 10),
  (2021, 1, 'Leon', 10),
  (2021, 2, 'Leon', 18),
  (2021, 3, 'Leon', 0),
  (2021, 4, 'Leon', 13),
  (2021, 5, 'Leon', 20),
  (2021, 6, 'Leon', 0),
  (2021, 7, 'Leon', 0),
  (2021, 1, 'Herres', 15),
  (2021, 2, 'Herres', 0),
  (2021, 3, 'Herres', 8),
  (2021, 4, 'Herres', 8),
  (2021, 5, 'Herres', 0),
  (2021, 6, 'Herres', 13),
  (2021, 7, 'Herres', 15),
  (2021, 1, 'Waldi', 2),
  (2021, 2, 'Waldi', 0),
  (2021, 3, 'Waldi', 9),
  (2021, 4, 'Waldi', 0),
  (2021, 5, 'Waldi', 14),
  (2021, 6, 'Waldi', 18),
  (2021, 7, 'Waldi', 12),
  (2021, 1, 'Marlon', 12),
  (2021, 2, 'Marlon', 0),
  (2021, 3, 'Marlon', 20),
  (2021, 4, 'Marlon', 4),
  (2021, 5, 'Marlon', 16),
  (2021, 6, 'Marlon', 0),
  (2021, 7, 'Marlon', 0),
  (2021, 1, 'Nico', 14),
  (2021, 2, 'Nico', 13),
  (2021, 3, 'Nico', 6),
  (2021, 4, 'Nico', 0),
  (2021, 5, 'Nico', 0),
  (2021, 6, 'Nico', 9),
  (2021, 7, 'Nico', 9),
  (2021, 1, 'Alexander', 0),
  (2021, 2, 'Alexander', 0),
  (2021, 3, 'Alexander', 0),
  (2021, 4, 'Alexander', 20),
  (2021, 5, 'Alexander', 25),
  (2021, 6, 'Alexander', 0),
  (2021, 7, 'Alexander', 0),
  (2021, 1, 'Christopher', 1),
  (2021, 2, 'Christopher', 6),
  (2021, 3, 'Christopher', 3),
  (2021, 4, 'Christopher', 10),
  (2021, 5, 'Christopher', 10),
  (2021, 6, 'Christopher', 10),
  (2021, 7, 'Christopher', 0),
  (2021, 1, 'Miles', 3),
  (2021, 2, 'Miles', 9),
  (2021, 3, 'Miles', 4),
  (2021, 4, 'Miles', 3),
  (2021, 5, 'Miles', 0),
  (2021, 6, 'Miles', 0),
  (2021, 7, 'Miles', 0),
  (2021, 1, 'Günna', 13),
  (2021, 2, 'Günna', 0),
  (2021, 3, 'Günna', 0),
  (2021, 4, 'Günna', 0),
  (2021, 5, 'Günna', 0),
  (2021, 6, 'Günna', 0),
  (2021, 7, 'Günna', 0),
  (2022, 1, 'Tobi', 16),
  (2022, 2, 'Tobi', 16),
  (2022, 3, 'Tobi', 12),
  (2022, 4, 'Tobi', 25),
  (2022, 5, 'Tobi', 20),
  (2022, 6, 'Tobi', 20),
  (2022, 7, 'Tobi', 18),
  (2022, 8, 'Tobi', 12),
  (2022, 9, 'Tobi', 12),
  (2022, 10, 'Tobi', 12),
  (2022, 11, 'Tobi', 20),
  (2022, 12, 'Tobi', 20),
  (2022, 1, 'Fabio', 25),
  (2022, 2, 'Fabio', 25),
  (2022, 3, 'Fabio', 13),
  (2022, 4, 'Fabio', 0),
  (2022, 5, 'Fabio', 18),
  (2022, 6, 'Fabio', 25),
  (2022, 7, 'Fabio', 25),
  (2022, 8, 'Fabio', 25),
  (2022, 9, 'Fabio', 0),
  (2022, 10, 'Fabio', 20),
  (2022, 11, 'Fabio', 15),
  (2022, 12, 'Fabio', 0),
  (2022, 1, 'Linus', 3),
  (2022, 2, 'Linus', 2),
  (2022, 3, 'Linus', 9),
  (2022, 4, 'Linus', 20),
  (2022, 5, 'Linus', 9),
  (2022, 6, 'Linus', 9),
  (2022, 7, 'Linus', 15),
  (2022, 8, 'Linus', 20),
  (2022, 9, 'Linus', 25),
  (2022, 10, 'Linus', 25),
  (2022, 11, 'Linus', 18),
  (2022, 12, 'Linus', 8),
  (2022, 1, 'Jan', 8),
  (2022, 2, 'Jan', 10),
  (2022, 3, 'Jan', 14),
  (2022, 4, 'Jan', 18),
  (2022, 5, 'Jan', 25),
  (2022, 6, 'Jan', 0),
  (2022, 7, 'Jan', 13),
  (2022, 8, 'Jan', 13),
  (2022, 9, 'Jan', 0),
  (2022, 10, 'Jan', 13),
  (2022, 11, 'Jan', 16),
  (2022, 12, 'Jan', 12),
  (2022, 1, 'Alexander', 15),
  (2022, 2, 'Alexander', 20),
  (2022, 3, 'Alexander', 25),
  (2022, 4, 'Alexander', 13),
  (2022, 5, 'Alexander', 15),
  (2022, 6, 'Alexander', 10),
  (2022, 7, 'Alexander', 0),
  (2022, 8, 'Alexander', 0),
  (2022, 9, 'Alexander', 20),
  (2022, 10, 'Alexander', 18),
  (2022, 11, 'Alexander', 0),
  (2022, 12, 'Alexander', 0),
  (2022, 1, 'Florian', 4),
  (2022, 2, 'Florian', 4),
  (2022, 3, 'Florian', 8),
  (2022, 4, 'Florian', 14),
  (2022, 5, 'Florian', 13),
  (2022, 6, 'Florian', 18),
  (2022, 7, 'Florian', 10),
  (2022, 8, 'Florian', 8),
  (2022, 9, 'Florian', 0),
  (2022, 10, 'Florian', 15),
  (2022, 11, 'Florian', 13),
  (2022, 12, 'Florian', 18),
  (2022, 1, 'Nico', 18),
  (2022, 2, 'Nico', 13),
  (2022, 3, 'Nico', 10),
  (2022, 4, 'Nico', 0),
  (2022, 5, 'Nico', 16),
  (2022, 6, 'Nico', 16),
  (2022, 7, 'Nico', 14),
  (2022, 8, 'Nico', 0),
  (2022, 9, 'Nico', 16),
  (2022, 10, 'Nico', 0),
  (2022, 11, 'Nico', 0),
  (2022, 12, 'Nico', 10),
  (2022, 1, 'Miles', 0),
  (2022, 2, 'Miles', 9),
  (2022, 3, 'Miles', 16),
  (2022, 4, 'Miles', 15),
  (2022, 5, 'Miles', 12),
  (2022, 6, 'Miles', 0),
  (2022, 7, 'Miles', 0),
  (2022, 8, 'Miles', 18),
  (2022, 9, 'Miles', 10),
  (2022, 10, 'Miles', 16),
  (2022, 11, 'Miles', 0),
  (2022, 12, 'Miles', 13),
  (2022, 1, 'Otto', 13),
  (2022, 2, 'Otto', 18),
  (2022, 3, 'Otto', 0),
  (2022, 4, 'Otto', 0),
  (2022, 5, 'Otto', 0),
  (2022, 6, 'Otto', 0),
  (2022, 7, 'Otto', 9),
  (2022, 8, 'Otto', 0),
  (2022, 9, 'Otto', 18),
  (2022, 10, 'Otto', 10),
  (2022, 11, 'Otto', 25),
  (2022, 12, 'Otto', 14),
  (2022, 1, 'Waldi', 12),
  (2022, 2, 'Waldi', 14),
  (2022, 3, 'Waldi', 6),
  (2022, 4, 'Waldi', 0),
  (2022, 5, 'Waldi', 14),
  (2022, 6, 'Waldi', 15),
  (2022, 7, 'Waldi', 6),
  (2022, 8, 'Waldi', 0),
  (2022, 9, 'Waldi', 15),
  (2022, 10, 'Waldi', 14),
  (2022, 11, 'Waldi', 0),
  (2022, 12, 'Waldi', 0),
  (2022, 1, 'Christopher', 2),
  (2022, 2, 'Christopher', 3),
  (2022, 3, 'Christopher', 4),
  (2022, 4, 'Christopher', 0),
  (2022, 5, 'Christopher', 10),
  (2022, 6, 'Christopher', 12),
  (2022, 7, 'Christopher', 4),
  (2022, 8, 'Christopher', 10),
  (2022, 9, 'Christopher', 14),
  (2022, 10, 'Christopher', 8),
  (2022, 11, 'Christopher', 14),
  (2022, 12, 'Christopher', 15),
  (2022, 1, 'Herres', 20),
  (2022, 2, 'Herres', 8),
  (2022, 3, 'Herres', 15),
  (2022, 4, 'Herres', 0),
  (2022, 5, 'Herres', 0),
  (2022, 6, 'Herres', 0),
  (2022, 7, 'Herres', 0),
  (2022, 8, 'Herres', 9),
  (2022, 9, 'Herres', 13),
  (2022, 10, 'Herres', 9),
  (2022, 11, 'Herres', 10),
  (2022, 12, 'Herres', 9),
  (2022, 1, 'Marlon', 10),
  (2022, 2, 'Marlon', 12),
  (2022, 3, 'Marlon', 0),
  (2022, 4, 'Marlon', 16),
  (2022, 5, 'Marlon', 0),
  (2022, 6, 'Marlon', 0),
  (2022, 7, 'Marlon', 20),
  (2022, 8, 'Marlon', 16),
  (2022, 9, 'Marlon', 0),
  (2022, 10, 'Marlon', 0),
  (2022, 11, 'Marlon', 0),
  (2022, 12, 'Marlon', 16),
  (2022, 1, 'Max', 0),
  (2022, 2, 'Max', 0),
  (2022, 3, 'Max', 0),
  (2022, 4, 'Max', 0),
  (2022, 5, 'Max', 0),
  (2022, 6, 'Max', 8),
  (2022, 7, 'Max', 0),
  (2022, 8, 'Max', 0),
  (2022, 9, 'Max', 0),
  (2022, 10, 'Max', 0),
  (2022, 11, 'Max', 12),
  (2022, 12, 'Max', 25),
  (2022, 1, 'Timo', 6),
  (2022, 2, 'Timo', 0),
  (2022, 3, 'Timo', 20),
  (2022, 4, 'Timo', 0),
  (2022, 5, 'Timo', 0),
  (2022, 6, 'Timo', 0),
  (2022, 7, 'Timo', 16),
  (2022, 8, 'Timo', 0),
  (2022, 9, 'Timo', 0),
  (2022, 10, 'Timo', 0),
  (2022, 11, 'Timo', 0),
  (2022, 12, 'Timo', 0),
  (2022, 1, 'Leon', 0),
  (2022, 2, 'Leon', 6),
  (2022, 3, 'Leon', 3),
  (2022, 4, 'Leon', 0),
  (2022, 5, 'Leon', 0),
  (2022, 6, 'Leon', 14),
  (2022, 7, 'Leon', 0),
  (2022, 8, 'Leon', 0),
  (2022, 9, 'Leon', 0),
  (2022, 10, 'Leon', 0),
  (2022, 11, 'Leon', 0),
  (2022, 12, 'Leon', 6),
  (2023, 1, 'Tobi', 16),
  (2023, 2, 'Tobi', 16),
  (2023, 3, 'Tobi', 16),
  (2023, 4, 'Tobi', 13),
  (2023, 5, 'Tobi', 7),
  (2023, 6, 'Tobi', 4),
  (2023, 7, 'Tobi', 15),
  (2023, 8, 'Tobi', 13),
  (2023, 9, 'Tobi', 16),
  (2023, 10, 'Tobi', 16),
  (2023, 11, 'Tobi', 16),
  (2023, 12, 'Tobi', 14),
  (2023, 13, 'Tobi', 16),
  (2023, 1, 'Otto', 14),
  (2023, 2, 'Otto', 9),
  (2023, 3, 'Otto', 12),
  (2023, 4, 'Otto', 14),
  (2023, 5, 'Otto', 16),
  (2023, 6, 'Otto', 8),
  (2023, 7, 'Otto', 16),
  (2023, 8, 'Otto', 15),
  (2023, 9, 'Otto', 4),
  (2023, 10, 'Otto', 9),
  (2023, 11, 'Otto', 14),
  (2023, 12, 'Otto', 16),
  (2023, 13, 'Otto', 12),
  (2023, 1, 'Jan', 5),
  (2023, 2, 'Jan', 7),
  (2023, 3, 'Jan', 8),
  (2023, 4, 'Jan', 15),
  (2023, 5, 'Jan', 15),
  (2023, 6, 'Jan', 14),
  (2023, 7, 'Jan', 11),
  (2023, 8, 'Jan', 16),
  (2023, 9, 'Jan', 12),
  (2023, 10, 'Jan', 12),
  (2023, 11, 'Jan', 15),
  (2023, 12, 'Jan', 6),
  (2023, 13, 'Jan', 13),
  (2023, 1, 'Florian', 9),
  (2023, 2, 'Florian', 14),
  (2023, 3, 'Florian', 10),
  (2023, 4, 'Florian', 11),
  (2023, 5, 'Florian', 11),
  (2023, 6, 'Florian', 16),
  (2023, 7, 'Florian', 9),
  (2023, 8, 'Florian', 10),
  (2023, 9, 'Florian', 8),
  (2023, 10, 'Florian', 15),
  (2023, 11, 'Florian', 10),
  (2023, 12, 'Florian', 10),
  (2023, 13, 'Florian', 14),
  (2023, 1, 'Linus', 7),
  (2023, 2, 'Linus', 8),
  (2023, 3, 'Linus', 12),
  (2023, 4, 'Linus', 8),
  (2023, 5, 'Linus', 13),
  (2023, 6, 'Linus', 10),
  (2023, 7, 'Linus', 14),
  (2023, 8, 'Linus', 11),
  (2023, 9, 'Linus', 8),
  (2023, 10, 'Linus', 11),
  (2023, 11, 'Linus', 6),
  (2023, 12, 'Linus', 12),
  (2023, 13, 'Linus', 9),
  (2023, 1, 'Nico', 11),
  (2023, 2, 'Nico', 12),
  (2023, 3, 'Nico', 14),
  (2023, 4, 'Nico', 16),
  (2023, 5, 'Nico', 9),
  (2023, 6, 'Nico', 6),
  (2023, 7, 'Nico', 12),
  (2023, 8, 'Nico', 7),
  (2023, 9, 'Nico', 6),
  (2023, 10, 'Nico', 7),
  (2023, 11, 'Nico', 5),
  (2023, 12, 'Nico', 4),
  (2023, 13, 'Nico', 3),
  (2023, 1, 'Marlon', 12),
  (2023, 2, 'Marlon', 5),
  (2023, 3, 'Marlon', 10),
  (2023, 4, 'Marlon', 0),
  (2023, 5, 'Marlon', 14),
  (2023, 6, 'Marlon', 10),
  (2023, 7, 'Marlon', 0),
  (2023, 8, 'Marlon', 0),
  (2023, 9, 'Marlon', 12),
  (2023, 10, 'Marlon', 14),
  (2023, 11, 'Marlon', 12),
  (2023, 12, 'Marlon', 8),
  (2023, 13, 'Marlon', 0),
  (2023, 1, 'Herres', 13),
  (2023, 2, 'Herres', 13),
  (2023, 3, 'Herres', 6),
  (2023, 4, 'Herres', 7),
  (2023, 5, 'Herres', 12),
  (2023, 6, 'Herres', 10),
  (2023, 7, 'Herres', 5),
  (2023, 8, 'Herres', 6),
  (2023, 9, 'Herres', 0),
  (2023, 10, 'Herres', 0),
  (2023, 11, 'Herres', 11),
  (2023, 12, 'Herres', 10),
  (2023, 13, 'Herres', 4),
  (2023, 1, 'Waldi', 10),
  (2023, 2, 'Waldi', 0),
  (2023, 3, 'Waldi', 4),
  (2023, 4, 'Waldi', 12),
  (2023, 5, 'Waldi', 8),
  (2023, 6, 'Waldi', 0),
  (2023, 7, 'Waldi', 8),
  (2023, 8, 'Waldi', 0),
  (2023, 9, 'Waldi', 16),
  (2023, 10, 'Waldi', 10),
  (2023, 11, 'Waldi', 7),
  (2023, 12, 'Waldi', 8),
  (2023, 13, 'Waldi', 7),
  (2023, 1, 'Christopher', 4),
  (2023, 2, 'Christopher', 4),
  (2023, 3, 'Christopher', 16),
  (2023, 4, 'Christopher', 9),
  (2023, 5, 'Christopher', 0),
  (2023, 6, 'Christopher', 6),
  (2023, 7, 'Christopher', 4),
  (2023, 8, 'Christopher', 9),
  (2023, 9, 'Christopher', 14),
  (2023, 10, 'Christopher', 4),
  (2023, 11, 'Christopher', 8),
  (2023, 12, 'Christopher', 6),
  (2023, 13, 'Christopher', 5),
  (2023, 1, 'Alexander', 8),
  (2023, 2, 'Alexander', 15),
  (2023, 3, 'Alexander', 8),
  (2023, 4, 'Alexander', 0),
  (2023, 5, 'Alexander', 10),
  (2023, 6, 'Alexander', 12),
  (2023, 7, 'Alexander', 13),
  (2023, 8, 'Alexander', 0),
  (2023, 9, 'Alexander', 0),
  (2023, 10, 'Alexander', 6),
  (2023, 11, 'Alexander', 0),
  (2023, 12, 'Alexander', 4),
  (2023, 13, 'Alexander', 11),
  (2023, 1, 'Fabio', 15),
  (2023, 2, 'Fabio', 0),
  (2023, 3, 'Fabio', 0),
  (2023, 4, 'Fabio', 0),
  (2023, 5, 'Fabio', 0),
  (2023, 6, 'Fabio', 0),
  (2023, 7, 'Fabio', 6),
  (2023, 8, 'Fabio', 14),
  (2023, 9, 'Fabio', 10),
  (2023, 10, 'Fabio', 5),
  (2023, 11, 'Fabio', 0),
  (2023, 12, 'Fabio', 12),
  (2023, 13, 'Fabio', 15),
  (2023, 1, 'Cederik', 0),
  (2023, 2, 'Cederik', 0),
  (2023, 3, 'Cederik', 0),
  (2023, 4, 'Cederik', 0),
  (2023, 5, 'Cederik', 0),
  (2023, 6, 'Cederik', 16),
  (2023, 7, 'Cederik', 10),
  (2023, 8, 'Cederik', 12),
  (2023, 9, 'Cederik', 14),
  (2023, 10, 'Cederik', 0),
  (2023, 11, 'Cederik', 13),
  (2023, 12, 'Cederik', 0),
  (2023, 13, 'Cederik', 8),
  (2023, 1, 'Miles', 0),
  (2023, 2, 'Miles', 11),
  (2023, 3, 'Miles', 4),
  (2023, 4, 'Miles', 0),
  (2023, 5, 'Miles', 5),
  (2023, 6, 'Miles', 4),
  (2023, 7, 'Miles', 0),
  (2023, 8, 'Miles', 8),
  (2023, 9, 'Miles', 0),
  (2023, 10, 'Miles', 8),
  (2023, 11, 'Miles', 9),
  (2023, 12, 'Miles', 16),
  (2023, 13, 'Miles', 6),
  (2023, 1, 'Leon', 0),
  (2023, 2, 'Leon', 10),
  (2023, 3, 'Leon', 14),
  (2023, 4, 'Leon', 0),
  (2023, 5, 'Leon', 4),
  (2023, 6, 'Leon', 12),
  (2023, 7, 'Leon', 7),
  (2023, 8, 'Leon', 0),
  (2023, 9, 'Leon', 0),
  (2023, 10, 'Leon', 13),
  (2023, 11, 'Leon', 0),
  (2023, 12, 'Leon', 0),
  (2023, 13, 'Leon', 10),
  (2023, 1, 'Max', 6),
  (2023, 2, 'Max', 6),
  (2023, 3, 'Max', 6),
  (2023, 4, 'Max', 10),
  (2023, 5, 'Max', 6),
  (2023, 6, 'Max', 8),
  (2023, 7, 'Max', 0),
  (2023, 8, 'Max', 5),
  (2023, 9, 'Max', 4),
  (2023, 10, 'Max', 0),
  (2023, 11, 'Max', 4),
  (2023, 12, 'Max', 14),
  (2023, 13, 'Max', 0),
  (2024, 1, 'Linus', 15),
  (2024, 2, 'Linus', 9),
  (2024, 3, 'Linus', 8),
  (2024, 4, 'Linus', 8),
  (2024, 5, 'Linus', 13),
  (2024, 6, 'Linus', 16),
  (2024, 7, 'Linus', 14),
  (2024, 8, 'Linus', 8),
  (2024, 9, 'Linus', 16),
  (2024, 10, 'Linus', 13),
  (2024, 11, 'Linus', 13),
  (2024, 12, 'Linus', 14),
  (2024, 13, 'Linus', 4),
  (2024, 1, 'Tobi', 11),
  (2024, 2, 'Tobi', 4),
  (2024, 3, 'Tobi', 14),
  (2024, 4, 'Tobi', 11),
  (2024, 5, 'Tobi', 15),
  (2024, 6, 'Tobi', 16),
  (2024, 7, 'Tobi', 6),
  (2024, 8, 'Tobi', 13),
  (2024, 9, 'Tobi', 14),
  (2024, 10, 'Tobi', 0),
  (2024, 11, 'Tobi', 15),
  (2024, 12, 'Tobi', 16),
  (2024, 13, 'Tobi', 13),
  (2024, 1, 'Jan', 10),
  (2024, 2, 'Jan', 13),
  (2024, 3, 'Jan', 0),
  (2024, 4, 'Jan', 12),
  (2024, 5, 'Jan', 16),
  (2024, 6, 'Jan', 8),
  (2024, 7, 'Jan', 10),
  (2024, 8, 'Jan', 14),
  (2024, 9, 'Jan', 16),
  (2024, 10, 'Jan', 10),
  (2024, 11, 'Jan', 14),
  (2024, 12, 'Jan', 4),
  (2024, 13, 'Jan', 14),
  (2024, 1, 'Alexander', 12),
  (2024, 2, 'Alexander', 12),
  (2024, 3, 'Alexander', 14),
  (2024, 4, 'Alexander', 16),
  (2024, 5, 'Alexander', 0),
  (2024, 6, 'Alexander', 12),
  (2024, 7, 'Alexander', 16),
  (2024, 8, 'Alexander', 0),
  (2024, 9, 'Alexander', 8),
  (2024, 10, 'Alexander', 16),
  (2024, 11, 'Alexander', 0),
  (2024, 12, 'Alexander', 12),
  (2024, 13, 'Alexander', 16),
  (2024, 1, 'Otto', 16),
  (2024, 2, 'Otto', 15),
  (2024, 3, 'Otto', 12),
  (2024, 4, 'Otto', 10),
  (2024, 5, 'Otto', 8),
  (2024, 6, 'Otto', 10),
  (2024, 7, 'Otto', 0),
  (2024, 8, 'Otto', 10),
  (2024, 9, 'Otto', 6),
  (2024, 10, 'Otto', 0),
  (2024, 11, 'Otto', 9),
  (2024, 12, 'Otto', 16),
  (2024, 13, 'Otto', 11),
  (2024, 1, 'Fabio', 7),
  (2024, 2, 'Fabio', 11),
  (2024, 3, 'Fabio', 10),
  (2024, 4, 'Fabio', 0),
  (2024, 5, 'Fabio', 12),
  (2024, 6, 'Fabio', 6),
  (2024, 7, 'Fabio', 0),
  (2024, 8, 'Fabio', 0),
  (2024, 9, 'Fabio', 12),
  (2024, 10, 'Fabio', 15),
  (2024, 11, 'Fabio', 12),
  (2024, 12, 'Fabio', 14),
  (2024, 13, 'Fabio', 9),
  (2024, 1, 'Florian', 0),
  (2024, 2, 'Florian', 7),
  (2024, 3, 'Florian', 16),
  (2024, 4, 'Florian', 14),
  (2024, 5, 'Florian', 14),
  (2024, 6, 'Florian', 0),
  (2024, 7, 'Florian', 0),
  (2024, 8, 'Florian', 16),
  (2024, 9, 'Florian', 10),
  (2024, 10, 'Florian', 7),
  (2024, 11, 'Florian', 10),
  (2024, 12, 'Florian', 8),
  (2024, 13, 'Florian', 5),
  (2024, 1, 'Waldi', 8),
  (2024, 2, 'Waldi', 16),
  (2024, 3, 'Waldi', 16),
  (2024, 4, 'Waldi', 6),
  (2024, 5, 'Waldi', 0),
  (2024, 6, 'Waldi', 0),
  (2024, 7, 'Waldi', 15),
  (2024, 8, 'Waldi', 12),
  (2024, 9, 'Waldi', 0),
  (2024, 10, 'Waldi', 11),
  (2024, 11, 'Waldi', 8),
  (2024, 12, 'Waldi', 8),
  (2024, 13, 'Waldi', 6),
  (2024, 1, 'Nico', 13),
  (2024, 2, 'Nico', 14),
  (2024, 3, 'Nico', 6),
  (2024, 4, 'Nico', 0),
  (2024, 5, 'Nico', 11),
  (2024, 6, 'Nico', 6),
  (2024, 7, 'Nico', 13),
  (2024, 8, 'Nico', 7),
  (2024, 9, 'Nico', 0),
  (2024, 10, 'Nico', 9),
  (2024, 11, 'Nico', 5),
  (2024, 12, 'Nico', 10),
  (2024, 13, 'Nico', 12),
  (2024, 1, 'Herres', 6),
  (2024, 2, 'Herres', 0),
  (2024, 3, 'Herres', 0),
  (2024, 4, 'Herres', 7),
  (2024, 5, 'Herres', 10),
  (2024, 6, 'Herres', 10),
  (2024, 7, 'Herres', 9),
  (2024, 8, 'Herres', 9),
  (2024, 9, 'Herres', 0),
  (2024, 10, 'Herres', 14),
  (2024, 11, 'Herres', 11),
  (2024, 12, 'Herres', 4),
  (2024, 13, 'Herres', 10),
  (2024, 1, 'Max', 0),
  (2024, 2, 'Max', 10),
  (2024, 3, 'Max', 0),
  (2024, 4, 'Max', 0),
  (2024, 5, 'Max', 0),
  (2024, 6, 'Max', 14),
  (2024, 7, 'Max', 12),
  (2024, 8, 'Max', 0),
  (2024, 9, 'Max', 6),
  (2024, 10, 'Max', 6),
  (2024, 11, 'Max', 6),
  (2024, 12, 'Max', 12),
  (2024, 13, 'Max', 7),
  (2024, 1, 'Christopher', 5),
  (2024, 2, 'Christopher', 5),
  (2024, 3, 'Christopher', 12),
  (2024, 4, 'Christopher', 9),
  (2024, 5, 'Christopher', 7),
  (2024, 6, 'Christopher', 8),
  (2024, 7, 'Christopher', 0),
  (2024, 8, 'Christopher', 0),
  (2024, 9, 'Christopher', 10),
  (2024, 10, 'Christopher', 0),
  (2024, 11, 'Christopher', 7),
  (2024, 12, 'Christopher', 0),
  (2024, 13, 'Christopher', 0),
  (2024, 1, 'Jakob', 0),
  (2024, 2, 'Jakob', 0),
  (2024, 3, 'Jakob', 10),
  (2024, 4, 'Jakob', 13),
  (2024, 5, 'Jakob', 0),
  (2024, 6, 'Jakob', 14),
  (2024, 7, 'Jakob', 0),
  (2024, 8, 'Jakob', 0),
  (2024, 9, 'Jakob', 0),
  (2024, 10, 'Jakob', 0),
  (2024, 11, 'Jakob', 0),
  (2024, 12, 'Jakob', 10),
  (2024, 13, 'Jakob', 15),
  (2024, 1, 'Miles', 0),
  (2024, 2, 'Miles', 6),
  (2024, 3, 'Miles', 6),
  (2024, 4, 'Miles', 5),
  (2024, 5, 'Miles', 0),
  (2024, 6, 'Miles', 12),
  (2024, 7, 'Miles', 7),
  (2024, 8, 'Miles', 0),
  (2024, 9, 'Miles', 8),
  (2024, 10, 'Miles', 8),
  (2024, 11, 'Miles', 0),
  (2024, 12, 'Miles', 0),
  (2024, 13, 'Miles', 8),
  (2024, 1, 'Marlon', 9),
  (2024, 2, 'Marlon', 0),
  (2024, 3, 'Marlon', 8),
  (2024, 4, 'Marlon', 0),
  (2024, 5, 'Marlon', 9),
  (2024, 6, 'Marlon', 0),
  (2024, 7, 'Marlon', 8),
  (2024, 8, 'Marlon', 11),
  (2024, 9, 'Marlon', 0),
  (2024, 10, 'Marlon', 0),
  (2024, 11, 'Marlon', 0),
  (2024, 12, 'Marlon', 6),
  (2024, 13, 'Marlon', 0),
  (2024, 1, 'Cederik', 14),
  (2024, 2, 'Cederik', 8),
  (2024, 3, 'Cederik', 0),
  (2024, 4, 'Cederik', 15),
  (2024, 5, 'Cederik', 0),
  (2024, 6, 'Cederik', 0),
  (2024, 7, 'Cederik', 0),
  (2024, 8, 'Cederik', 0),
  (2024, 9, 'Cederik', 0),
  (2024, 10, 'Cederik', 12),
  (2024, 11, 'Cederik', 0),
  (2024, 12, 'Cederik', 0),
  (2024, 13, 'Cederik', 0),
  (2024, 1, 'Leon', 0),
  (2024, 2, 'Leon', 0),
  (2024, 3, 'Leon', 0),
  (2024, 4, 'Leon', 0),
  (2024, 5, 'Leon', 0),
  (2024, 6, 'Leon', 0),
  (2024, 7, 'Leon', 11),
  (2024, 8, 'Leon', 15),
  (2024, 9, 'Leon', 12),
  (2024, 10, 'Leon', 0),
  (2024, 11, 'Leon', 0),
  (2024, 12, 'Leon', 0),
  (2024, 13, 'Leon', 0),
  (2024, 1, 'Lutz', 0),
  (2024, 2, 'Lutz', 0),
  (2024, 3, 'Lutz', 0),
  (2024, 4, 'Lutz', 0),
  (2024, 5, 'Lutz', 0),
  (2024, 6, 'Lutz', 0),
  (2024, 7, 'Lutz', 0),
  (2024, 8, 'Lutz', 0),
  (2024, 9, 'Lutz', 0),
  (2024, 10, 'Lutz', 0),
  (2024, 11, 'Lutz', 16),
  (2024, 12, 'Lutz', 6),
  (2024, 13, 'Lutz', 0)
on conflict (year, wm, name) do update set points = excluded.points;
insert into public.history_stats (year, name, points, evenings) values
  (2021, 'Tobi', 149, 7),
  (2021, 'Florian', 95, 6),
  (2021, 'Linus', 88, 7),
  (2021, 'Otto', 86, 6),
  (2021, 'Fabio', 72, 5),
  (2021, 'Jakob', 70, 4),
  (2021, 'Timo', 70, 5),
  (2021, 'Jan', 62, 6),
  (2021, 'Leon', 61, 4),
  (2021, 'Herres', 59, 5),
  (2021, 'Waldi', 55, 5),
  (2021, 'Marlon', 52, 4),
  (2021, 'Nico', 51, 5),
  (2021, 'Alexander', 45, 2),
  (2021, 'Christopher', 40, 6),
  (2021, 'Miles', 19, 4),
  (2021, 'Günna', 13, 1),
  (2022, 'Tobi', 203, 12),
  (2022, 'Fabio', 191, 9),
  (2022, 'Linus', 163, 12),
  (2022, 'Jan', 142, 10),
  (2022, 'Alexander', 136, 8),
  (2022, 'Florian', 125, 11),
  (2022, 'Nico', 113, 8),
  (2022, 'Miles', 109, 8),
  (2022, 'Otto', 107, 7),
  (2022, 'Waldi', 96, 8),
  (2022, 'Christopher', 96, 11),
  (2022, 'Herres', 93, 8),
  (2022, 'Marlon', 90, 6),
  (2022, 'Max', 45, 3),
  (2022, 'Timo', 42, 3),
  (2022, 'Leon', 29, 4),
  (2023, 'Tobi', 178, 13),
  (2023, 'Otto', 159, 13),
  (2023, 'Jan', 149, 13),
  (2023, 'Florian', 147, 13),
  (2023, 'Linus', 129, 13),
  (2023, 'Nico', 112, 13),
  (2023, 'Marlon', 97, 9),
  (2023, 'Herres', 97, 11),
  (2023, 'Waldi', 90, 10),
  (2023, 'Christopher', 89, 12),
  (2023, 'Alexander', 87, 9),
  (2023, 'Fabio', 77, 7),
  (2023, 'Cederik', 73, 6),
  (2023, 'Miles', 71, 9),
  (2023, 'Leon', 70, 7),
  (2023, 'Max', 69, 10),
  (2024, 'Linus', 151, 13),
  (2024, 'Tobi', 148, 12),
  (2024, 'Jan', 141, 12),
  (2024, 'Alexander', 134, 10),
  (2024, 'Otto', 123, 11),
  (2024, 'Fabio', 108, 10),
  (2024, 'Florian', 107, 10),
  (2024, 'Waldi', 106, 10),
  (2024, 'Nico', 106, 11),
  (2024, 'Herres', 90, 10),
  (2024, 'Max', 73, 8),
  (2024, 'Christopher', 63, 8),
  (2024, 'Jakob', 62, 5),
  (2024, 'Miles', 60, 8),
  (2024, 'Marlon', 51, 6),
  (2024, 'Cederik', 49, 4),
  (2024, 'Leon', 38, 3),
  (2024, 'Lutz', 22, 2)
on conflict (year, name) do update set points = excluded.points, evenings = excluded.evenings;

-- 2021–2024: 0 Punkte = nicht dabei (keine Zeile)
delete from public.history_wm where year between 2021 and 2024 and points = 0;

-- 2020 (5 WMs): 0 Punkte = dabei, aber ohne Punkte; nicht dabei = keine Zeile
delete from public.history_wm where year = 2020;
insert into public.history_wm (year, wm, name, points) values
  (2020, 1, 'Linus', 2),
  (2020, 2, 'Linus', 15),
  (2020, 3, 'Linus', 7),
  (2020, 4, 'Linus', 4),
  (2020, 5, 'Linus', 8),
  (2020, 1, 'Tobi', 10),
  (2020, 2, 'Tobi', 6),
  (2020, 3, 'Tobi', 8),
  (2020, 4, 'Tobi', 6),
  (2020, 5, 'Tobi', 4),
  (2020, 1, 'Timo', 0),
  (2020, 2, 'Timo', 10),
  (2020, 3, 'Timo', 15),
  (2020, 4, 'Timo', 5),
  (2020, 5, 'Timo', 1),
  (2020, 1, 'Fabio', 15),
  (2020, 2, 'Fabio', 0),
  (2020, 3, 'Fabio', 6),
  (2020, 4, 'Fabio', 7),
  (2020, 5, 'Fabio', 3),
  (2020, 1, 'Marlon', 6),
  (2020, 2, 'Marlon', 1),
  (2020, 3, 'Marlon', 5),
  (2020, 4, 'Marlon', 2),
  (2020, 5, 'Marlon', 15),
  (2020, 1, 'Günna', 4),
  (2020, 2, 'Günna', 0),
  (2020, 3, 'Günna', 0),
  (2020, 4, 'Günna', 15),
  (2020, 5, 'Günna', 5),
  (2020, 1, 'Florian', 5),
  (2020, 2, 'Florian', 2),
  (2020, 3, 'Florian', 2),
  (2020, 4, 'Florian', 1),
  (2020, 5, 'Florian', 10),
  (2020, 1, 'Nico', 3),
  (2020, 2, 'Nico', 8),
  (2020, 3, 'Nico', 0),
  (2020, 4, 'Nico', 8),
  (2020, 2, 'Herres', 7),
  (2020, 3, 'Herres', 10),
  (2020, 4, 'Herres', 0),
  (2020, 5, 'Herres', 0),
  (2020, 1, 'Waldi', 0),
  (2020, 2, 'Waldi', 0),
  (2020, 3, 'Waldi', 0),
  (2020, 4, 'Waldi', 10),
  (2020, 5, 'Waldi', 6),
  (2020, 1, 'Christopher', 8),
  (2020, 2, 'Christopher', 0),
  (2020, 3, 'Christopher', 0),
  (2020, 4, 'Christopher', 0),
  (2020, 5, 'Christopher', 7),
  (2020, 1, 'Otto', 7),
  (2020, 2, 'Otto', 0),
  (2020, 3, 'Otto', 3),
  (2020, 4, 'Otto', 0),
  (2020, 5, 'Otto', 0),
  (2020, 1, 'Jan', 1),
  (2020, 2, 'Jan', 4),
  (2020, 3, 'Jan', 1),
  (2020, 4, 'Jan', 3),
  (2020, 5, 'Jan', 0),
  (2020, 2, 'Miles', 3),
  (2020, 3, 'Miles', 4),
  (2020, 4, 'Miles', 0),
  (2020, 1, 'Alexander', 0),
  (2020, 2, 'Alexander', 5),
  (2020, 4, 'Alexander', 0),
  (2020, 5, 'Leon', 2)
on conflict (year, wm, name) do update set points = excluded.points;
insert into public.history_stats (year, name, points, evenings) values
  (2020, 'Linus', 36, 5),
  (2020, 'Tobi', 34, 5),
  (2020, 'Timo', 31, 5),
  (2020, 'Fabio', 31, 5),
  (2020, 'Marlon', 29, 5),
  (2020, 'Günna', 24, 5),
  (2020, 'Florian', 20, 5),
  (2020, 'Nico', 19, 4),
  (2020, 'Herres', 17, 4),
  (2020, 'Waldi', 16, 5),
  (2020, 'Christopher', 15, 5),
  (2020, 'Otto', 10, 5),
  (2020, 'Jan', 9, 5),
  (2020, 'Miles', 7, 3),
  (2020, 'Alexander', 5, 3),
  (2020, 'Leon', 2, 1)
on conflict (year, name) do update set points = excluded.points, evenings = excluded.evenings;

-- ---------- Abwesenheits-Strafe (Ø der Anwesenden) ----------
alter table public.fines drop constraint if exists fines_kind_check;
alter table public.fines add constraint fines_kind_check check (kind in ('strafe', 'platz', 'abwesend'));

-- ---------- Löschrecht für Strafen (z. B. Linus) ----------
create or replace function public.can_delete_fines() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_super or can_delete_fines from public.profiles where id = auth.uid()), false);
$$;
drop policy if exists "loeschberechtigt" on public.fines;
create policy "loeschberechtigt" on public.fines for delete to authenticated using (public.can_delete_fines());
do $$ begin
  if not exists (select 1 from public.app_migrations where name = 'linus_loeschen') then
    update public.profiles set can_delete_fines = true where lower(name) = 'linus';
    update public.member_roster set can_delete_fines = true where lower(name) = 'linus';
    insert into public.app_migrations (name) values ('linus_loeschen');
  end if;
end $$;

select 'Update erfolgreich ✔' as ergebnis;
