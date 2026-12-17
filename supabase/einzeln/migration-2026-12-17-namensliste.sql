-- Namensliste: nur diese Namen dürfen sich registrieren; Admin-Rechte werden automatisch vergeben
create table if not exists public.member_roster (
  name text primary key,
  is_admin boolean not null default false
);
alter table public.member_roster enable row level security;
drop policy if exists "lesen" on public.member_roster;
drop policy if exists "admin" on public.member_roster;
create policy "lesen" on public.member_roster for select to authenticated using (true);
create policy "admin" on public.member_roster for all to authenticated using (public.is_admin()) with check (public.is_admin());

insert into public.member_roster (name, is_admin) values
  ('Otto', true), ('Marlon', true), ('Jan', true), ('Nico', true), ('Tobi', true),
  ('Max', false), ('Lutz', false), ('Christopher', false), ('Herres', false), ('Leon', false),
  ('Jakob', false), ('Florian', false), ('Marcel', false), ('Miles', false), ('Fabio', false),
  ('Waldi', false), ('Alexander', false), ('Linus', false),
  ('Tablet', true)
on conflict (name) do update set is_admin = excluded.is_admin;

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
  insert into public.profiles (id, name, is_admin)
  values (new.id,
          coalesce(r.name, new.raw_user_meta_data->>'name', 'Mitglied'),
          coalesce(r.is_admin, false) or first_user);
  return new;
end;
$$;
