-- Strafenkatalog mit Abschnitten + "zahlen alle" (180 / High Finish)
alter table public.fine_catalog add column if not exists category text not null default '';
alter table public.fine_catalog add column if not exists for_all boolean not null default false;
alter table public.fine_catalog add column if not exists sort int not null default 0;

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
