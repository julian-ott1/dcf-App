-- Dart-WM: Nummerierung (in der App berechnet), Doppel-WM, Ranglisten-Stand 2025/2026
alter table public.events add column if not exists is_double boolean;  -- leer = automatisch jede 3. Dart-WM
update public.events set title = 'Dart-WM' where title = 'Dartabend';
alter table public.events alter column title set default 'Dart-WM';

create table if not exists public.history_stats (
  year int not null,
  name text not null,
  points int not null,
  evenings int not null,
  primary key (year, name)
);
alter table public.history_stats enable row level security;
drop policy if exists "lesen" on public.history_stats;
drop policy if exists "admin" on public.history_stats;
create policy "lesen" on public.history_stats for select to authenticated using (true);
create policy "admin" on public.history_stats for all to authenticated using (public.is_admin()) with check (public.is_admin());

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
