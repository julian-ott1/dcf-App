-- Gastspieler pro Abend + Teams mit Gästen
alter table public.events add column if not exists guests text[];

drop table if exists public.event_teams;
create table public.event_teams (
  id bigint generated always as identity primary key,
  event_id uuid not null references public.events on delete cascade,
  member_id uuid references public.profiles on delete cascade,
  guest text,
  team int not null,
  check ((member_id is null) <> (guest is null))
);
alter table public.event_teams enable row level security;
create policy "lesen" on public.event_teams for select to authenticated using (true);
create policy "admin" on public.event_teams for all to authenticated using (public.is_admin()) with check (public.is_admin());
