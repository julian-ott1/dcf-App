-- Geräte-Konten (z. B. Tablet): Admin-Rechte, aber nicht als Mitglied sichtbar
alter table public.profiles add column if not exists is_hidden boolean not null default false;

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
