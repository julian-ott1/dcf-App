-- Rechte-Stufen: Super-Admin (alles) > Admin (nur Strafen am Abend vergeben) > Mitglied
alter table public.profiles add column if not exists is_super boolean not null default false;
alter table public.member_roster add column if not exists is_super boolean not null default false;

update public.profiles set is_super = true, is_admin = true where name in ('Otto', 'Tablet');
update public.member_roster set is_super = true, is_admin = true where name in ('Otto', 'Tablet');

create or replace function public.is_super() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_super from public.profiles where id = auth.uid()), false);
$$;

-- Nur Super-Admins dürfen Rollen und Status ändern
create or replace function public.protect_admin_flag() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.is_admin is distinct from old.is_admin
      or new.is_super is distinct from old.is_super
      or new.is_hidden is distinct from old.is_hidden
      or new.is_passive is distinct from old.is_passive)
     and not public.is_super() then
    raise exception 'Nur Super-Admins dürfen das ändern';
  end if;
  return new;
end;
$$;

-- Registrierung übernimmt Rollen aus der Namensliste
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  code text;
  r public.member_roster%rowtype;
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
  insert into public.profiles (id, name, is_admin, is_super, is_passive)
  values (new.id,
          coalesce(r.name, new.raw_user_meta_data->>'name', 'Mitglied'),
          coalesce(r.is_admin, false) or first_user,
          coalesce(r.is_super, false) or first_user,
          coalesce(r.is_passive, false));
  return new;
end;
$$;

-- Schreibrechte: alles nur Super-Admin ...
drop policy if exists "admin" on public.settings;
create policy "admin" on public.settings for update to authenticated using (public.is_super());
drop policy if exists "admin" on public.events;
create policy "admin" on public.events for all to authenticated using (public.is_super()) with check (public.is_super());
drop policy if exists "admin" on public.fine_catalog;
create policy "admin" on public.fine_catalog for all to authenticated using (public.is_super()) with check (public.is_super());
drop policy if exists "admin" on public.placements;
create policy "admin" on public.placements for all to authenticated using (public.is_super()) with check (public.is_super());
drop policy if exists "admin" on public.member_roster;
create policy "admin" on public.member_roster for all to authenticated using (public.is_super()) with check (public.is_super());
drop policy if exists "admin" on public.history_stats;
create policy "admin" on public.history_stats for all to authenticated using (public.is_super()) with check (public.is_super());
drop policy if exists "admin" on public.event_teams;
create policy "admin" on public.event_teams for all to authenticated using (public.is_super()) with check (public.is_super());
drop policy if exists "eigenes profil oder admin" on public.profiles;
create policy "eigenes profil oder admin" on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_super()) with check (id = auth.uid() or public.is_super());
drop policy if exists "eigene zusage" on public.attendance;
create policy "eigene zusage" on public.attendance for all to authenticated
  using (member_id = auth.uid() or public.is_super()) with check (member_id = auth.uid() or public.is_super());

-- ... außer Strafen: Admins dürfen an offenen Abenden Strafen vergeben und löschen,
-- als bezahlt markieren und alles andere nur Super-Admins
drop policy if exists "admin" on public.fines;
drop policy if exists "admin vergeben" on public.fines;
drop policy if exists "admin loeschen" on public.fines;
drop policy if exists "super" on public.fines;
create policy "super" on public.fines for all to authenticated using (public.is_super()) with check (public.is_super());
create policy "admin vergeben" on public.fines for insert to authenticated with check (
  public.is_admin() and exists (select 1 from public.events e where e.id = event_id and e.status <> 'geschlossen'));
create policy "admin loeschen" on public.fines for delete to authenticated using (
  public.is_admin() and kind = 'strafe' and exists (select 1 from public.events e where e.id = event_id and e.status <> 'geschlossen'));
