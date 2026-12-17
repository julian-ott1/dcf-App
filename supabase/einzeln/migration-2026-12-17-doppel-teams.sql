-- Von Hand angepasste Teams der Doppel-WM (ohne Eintrag: automatische Einteilung in der App)
create table if not exists public.event_teams (
  event_id uuid references public.events on delete cascade,
  member_id uuid references public.profiles on delete cascade,
  team int not null,
  primary key (event_id, member_id)
);
alter table public.event_teams enable row level security;
drop policy if exists "lesen" on public.event_teams;
drop policy if exists "admin" on public.event_teams;
create policy "lesen" on public.event_teams for select to authenticated using (true);
create policy "admin" on public.event_teams for all to authenticated using (public.is_admin()) with check (public.is_admin());
