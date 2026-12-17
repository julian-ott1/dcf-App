-- Status "passiv": nur Admins dürfen ihn ändern
alter table public.profiles add column if not exists is_passive boolean not null default false;
alter table public.member_roster add column if not exists is_passive boolean not null default false;

update public.member_roster set is_passive = true where name in ('Fabio', 'Jakob');
update public.profiles set is_passive = true where name in ('Fabio', 'Jakob');

-- Mitglieder dürfen Admin-, Geräte- und Passiv-Status nicht selbst ändern
create or replace function public.protect_admin_flag() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.is_admin is distinct from old.is_admin
      or new.is_hidden is distinct from old.is_hidden
      or new.is_passive is distinct from old.is_passive)
     and not public.is_admin() then
    raise exception 'Nur Admins dürfen das ändern';
  end if;
  return new;
end;
$$;

-- Registrierung übernimmt Admin- und Passiv-Status aus der Namensliste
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
  insert into public.profiles (id, name, is_admin, is_passive)
  values (new.id,
          coalesce(r.name, new.raw_user_meta_data->>'name', 'Mitglied'),
          coalesce(r.is_admin, false) or first_user,
          coalesce(r.is_passive, false));
  return new;
end;
$$;
