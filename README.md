# DCF – Dartclub Frohnhausen Web-App

Mobile Web-App (PWA) für den Dartclub Frohnhausen: Termine, Zu-/Absagen, Strafen mit Katalog und PayPal-Link, Platzierungen pro Abend und Jahresrangliste. Lässt sich über Safari/Chrome „Zum Home-Bildschirm“ wie eine App installieren.

- **Ohne Supabase-Zugangsdaten** läuft die App im **Demo-Modus** (Daten nur im Browser).
- **Mit Supabase** werden alle Daten zentral gespeichert, Login mit Name + Passwort, Registrierung nur per Einladungslink.

## Einrichtung (einmalig, alles kostenlos)

### 1. Supabase (Datenbank + Login)
1. Auf https://supabase.com mit GitHub anmelden → **New project** (Name `dcf`, Region *Frankfurt (eu-central-1)*, Datenbank-Passwort notieren).
2. Links **SQL Editor** → **New query** → den kompletten Inhalt von `supabase/schema.sql` einfügen → **Run**. Danach genauso `supabase/update-alles.sql` (kann bei jedem Update gefahrlos erneut ausgeführt werden).
3. Links **Authentication → Sign In / Providers → Email**: **„Confirm email“ ausschalten** und speichern. (Mitglieder melden sich nur mit Name + Passwort an, es werden keine Mails verschickt.)
4. **Project Settings → API**: `Project URL` und `anon public` Key kopieren.

### 2. Vercel (Hosting)
1. Auf https://vercel.com mit GitHub anmelden → **Add New → Project** → Repo `dcf-app` importieren.
2. Unter **Environment Variables** eintragen:
   - `VITE_SUPABASE_URL` = Project URL
   - `VITE_SUPABASE_ANON_KEY` = anon public Key
3. **Deploy**. Die App läuft dann unter `https://dcf-app-….vercel.app`.

### 3. Erstes Admin-Konto
- Wer sich **als Erstes** registriert, wird automatisch Admin.
- Den Einladungscode für die erste Registrierung findet ihr in Supabase unter **Table Editor → settings → invite_code**. Link: `https://<eure-app>.vercel.app/?einladung=<invite_code>`
- Danach in der App: **Mehr → Einladungslink & PayPal** → Link kopieren und an alle Mitglieder schicken, PayPal.me-Namen eintragen.
- Unter **Mehr → Mitglieder** die weiteren 4 Admins ernennen.

## Ablauf an einem Dartabend (Admins)
1. **Start → Abend verwalten → Abend starten**
2. Strafen vergeben: Mitglied antippen → Strafe aus dem Katalog antippen
3. **Platzierungen**: Platz 1–16 eintragen → speichern
4. **Abend abschließen** → erst jetzt sehen alle Mitglieder ihre Strafen und können per PayPal bezahlen
5. Eingegangene Zahlungen unter **Strafen → Mitglied → als bezahlt markieren**

## Punkte für die Rangliste
Platz 1 = 16 Punkte, Platz 2 = 15 … Platz 16 = 1 Punkt. Wer nicht dabei war, bekommt 0 Punkte.

## Platzierungsgebühr
Platz 1 = 0 €, jeder weitere Platz 0,50 € mehr (Platz 16 = 7,50 €). Wird beim Speichern der Platzierungen automatisch als Strafe eingetragen. Anpassbar in `src/util.ts` (`PLACE_FEE_STEP`).

## Entwicklung
```bash
npm install
npm run dev      # Demo-Modus
cp .env.example .env.local   # Supabase-Daten eintragen für Live-Modus
npm run build
```
