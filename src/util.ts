import type { ClubEvent, Fine, Member, Placement, Snapshot } from './types';

const eur = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
export const money = (n: number) => eur.format(n);

export const parseDate = (d: string) => new Date(d + 'T12:00:00');
export const fmtLong = (d: string) =>
  parseDate(d).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const fmtShort = (d: string) =>
  parseDate(d).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
export const dayNum = (d: string) => parseDate(d).getDate();
export const monthShort = (d: string) =>
  parseDate(d).toLocaleDateString('de-DE', { month: 'short' }).replace('.', '');
export const weekdayShort = (d: string) =>
  parseDate(d).toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '');

export const todayISO = () => {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
};

export const daysUntil = (d: string) => {
  const ms = parseDate(d).getTime() - parseDate(todayISO()).getTime();
  return Math.round(ms / 86400000);
};

export const inDays = (n: number) => (n === 0 ? 'heute' : n === 1 ? 'morgen' : n < 0 ? 'vorbei' : `in ${n} Tagen`);

/** Fixe Termine: Samstage im 4-Wochen-Rhythmus ab 02.01.2027 */
export function generateDates(start = '2027-01-02', count = 13): string[] {
  const out: string[] = [];
  const d = parseDate(start);
  for (let i = 0; i < count; i++) {
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
    d.setDate(d.getDate() + 28);
  }
  return out;
}

export const sortEvents = (evs: ClubEvent[]) => [...evs].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

export function nextEvent(s: Snapshot): ClubEvent | undefined {
  const t = todayISO();
  return sortEvents(s.events).find((e) => e.status !== 'geschlossen' && e.date >= t) ??
    sortEvents(s.events).find((e) => e.status === 'laufend');
}

export function lastClosedEvent(s: Snapshot): ClubEvent | undefined {
  return sortEvents(s.events).filter((e) => e.status === 'geschlossen').pop();
}

/** Punkte pro Abend. Einzel: Platz 1 = 16 … Platz 16 = 1. Doppel-WM (Teams): Platz 1 = 16, Platz 2 = 14 … (je Spieler) */
export const pointsFor = (place: number, double = false) => Math.max(0, double ? 18 - 2 * place : 17 - place);

const isWm = (e: ClubEvent) => /^(Dart-WM|Dartabend)$/i.test(e.title);
/** Laufende Nummer der Dart-WM (1. Dart-WM = 02.01.2027) */
export const wmNumber = (s: Snapshot, e: ClubEvent) => {
  if (!isWm(e)) return null;
  return sortEvents(s.events).filter(isWm).findIndex((x) => x.id === e.id) + 1;
};
export const isDouble = (s: Snapshot, e: ClubEvent) => {
  if (e.is_double != null) return e.is_double;
  const n = wmNumber(s, e);
  return n != null && n % 3 === 0;
};
export const eventLabel = (s: Snapshot, e: ClubEvent) => {
  const n = wmNumber(s, e);
  if (n == null) return e.title;
  return `${n}. ${isDouble(s, e) ? 'Doppel-WM' : 'Dart-WM'}`;
};

export type RankRow = { key: string; name: string; memberId?: string; points: number; evenings: number; wins: number; best: number | null; former?: boolean };

export function ranking(s: Snapshot, year: number): RankRow[] {
  const closedEvents = s.events.filter((e) => e.status === 'geschlossen' && parseDate(e.date).getFullYear() === year);
  const closed = new Set(closedEvents.map((e) => e.id));
  const evById = new Map(closedEvents.map((e) => [e.id, e]));
  const dbl = new Set(closedEvents.filter((e) => isDouble(s, e)).map((e) => e.id));
  const hist = (s.history ?? []).filter((h) => h.year === year);
  const histFor = (name: string) => hist.find((h) => h.name.toLowerCase() === name.toLowerCase());
  const rows: RankRow[] = s.members
    .filter((m) => !m.is_passive || histFor(m.name) || s.placements.some((p) => p.member_id === m.id && closed.has(p.event_id)))
    .map((m) => {
      const ps = s.placements.filter((p: Placement) => p.member_id === m.id && closed.has(p.event_id));
      const h = histFor(m.name);
      return {
        key: m.id,
        name: m.name,
        memberId: m.id,
        points: ps.reduce((a, p) => a + pointsFor(scoredPlace(s, evById.get(p.event_id)!, p.place), dbl.has(p.event_id)), 0) + (h?.points ?? 0),
        evenings: ps.length + (h?.evenings ?? 0),
        wins: ps.filter((p) => p.place === 1).length,
        best: ps.length ? Math.min(...ps.map((p) => p.place)) : null,
      };
    });
  // ehemalige Mitglieder / noch nicht registrierte aus der Historie
  for (const h of hist)
    if (!s.members.some((m) => m.name.toLowerCase() === h.name.toLowerCase()))
      rows.push({ key: 'h-' + h.name, name: h.name, points: h.points, evenings: h.evenings, wins: 0, best: null, former: !(s.roster ?? []).some((r) => r.name.toLowerCase() === h.name.toLowerCase()) });
  if (!closedEvents.length && !hist.length) return rows.map((r) => r);
  return rows.sort((a, b) => b.points - a.points || b.wins - a.wins || a.name.localeCompare(b.name));
}

/** Platzierungsgebühr: Platz 1 = 0 €, Platz 2 = 0,50 €, Platz 3 = 1,00 € … */
export const PLACE_FEE_STEP = 0.5;
export const placeFee = (place: number) => Math.max(0, place - 1) * PLACE_FEE_STEP;
export const placeFeeName = (place: number) => `Platzierung (${place}. Platz)`;

export const CATEGORIES = ['Im Spiel', 'Von allen getragen', 'Außerhalb des Spiels'];
export const sortCatalog = <T extends { category?: string; sort?: number; name: string }>(items: T[]) =>
  [...items].sort(
    (a, b) =>
      catIndex(a.category) - catIndex(b.category) || (a.sort ?? 0) - (b.sort ?? 0) || a.name.localeCompare(b.name),
  );
const catIndex = (c?: string) => {
  const i = CATEGORIES.indexOf(c ?? '');
  return i < 0 ? 99 : i;
};
export const groupCatalog = <T extends { category?: string; sort?: number; name: string }>(items: T[]) => {
  const out: [string, T[]][] = [];
  for (const it of sortCatalog(items)) {
    const c = it.category || 'Sonstiges';
    const g = out.find((x) => x[0] === c);
    if (g) g[1].push(it);
    else out.push([c, [it]]);
  }
  return out;
};

export const activeMembers = (s: Snapshot) => s.members.filter((m) => !m.is_passive);
/** Teilnehmer eines Abends: alle aktiven + passive, die für diesen Abend zugesagt haben */
export const participants = (s: Snapshot, eventId: string) =>
  s.members.filter(
    (m) => !m.is_passive || s.attendance.some((a) => a.event_id === eventId && a.member_id === m.id && a.status === 'dabei'),
  );

export const sum = (fs: Fine[]) => fs.reduce((a, f) => a + Number(f.amount), 0);

export const visibleFines = (s: Snapshot, isAdmin: boolean) => {
  if (isAdmin) return s.fines;
  const closed = new Set(s.events.filter((e) => e.status === 'geschlossen').map((e) => e.id));
  return s.fines.filter((f) => closed.has(f.event_id));
};

export const initials = (name: string) => (name.trim()[0] ?? '?').toUpperCase();

export const paypalLink = (paypalMe: string, amount: number) => {
  const handle = paypalMe.replace(/^https?:\/\/(www\.)?paypal\.me\//i, '').replace(/\/.*$/, '').trim();
  if (!handle) return null;
  return `https://paypal.me/${encodeURIComponent(handle)}/${amount.toFixed(2)}EUR`;
};

export const slug = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '');

/** Punkteschnitt pro gespieltem Abend im Jahr des Abends, nur Abende VOR diesem Abend */
export function averagesBefore(s: Snapshot, ev: ClubEvent) {
  const year = parseDate(ev.date).getFullYear();
  const prev = s.events.filter((e) => e.status === 'geschlossen' && e.date < ev.date && parseDate(e.date).getFullYear() === year);
  const ids = new Set(prev.map((e) => e.id));
  const dbl = new Set(prev.filter((e) => isDouble(s, e)).map((e) => e.id));
  const out = new Map<string, { points: number; evenings: number; avg: number }>();
  for (const m of s.members) {
    const ps = s.placements.filter((p) => p.member_id === m.id && ids.has(p.event_id));
    const points = ps.reduce((a, p) => a + pointsFor(scoredPlace(s, prev.find((e) => e.id === p.event_id)!, p.place), dbl.has(p.event_id)), 0);
    out.set(m.id, { points, evenings: ps.length, avg: ps.length ? points / ps.length : 0 });
  }
  return out;
}

/** Automatische Doppel-Teams: Bester mit Schlechtestem, Zweiter mit Vorletztem … (nur Zusagen) */
export function autoTeams(s: Snapshot, ev: ClubEvent): string[][] {
  const yes = s.attendance.filter((a) => a.event_id === ev.id && a.status === 'dabei').map((a) => a.member_id);
  const pool = s.members.filter((m) => yes.includes(m.id));
  const avg = averagesBefore(s, ev);
  const sorted = [...pool].sort(
    (a, b) => avg.get(b.id)!.avg - avg.get(a.id)!.avg || avg.get(b.id)!.points - avg.get(a.id)!.points || a.name.localeCompare(b.name),
  );
  const teams: string[][] = [];
  for (let i = 0, j = sorted.length - 1; i <= j; i++, j--) teams.push(i === j ? [sorted[i].id] : [sorted[i].id, sorted[j].id]);
  // Gäste füllen Teams ohne Partner auf, übrige Gäste bilden eigene Teams
  const guests = (ev.guests ?? []).map(guestKey);
  for (const t of teams) if (t.length === 1 && guests.length) t.push(guests.shift()!);
  while (guests.length) teams.push(guests.splice(0, 2));
  return teams;
}

/** Teams eines Abends: von Hand angepasst, sonst automatisch */
export function teamsFor(s: Snapshot, ev: ClubEvent): { teams: string[][]; manual: boolean } {
  const saved = (s.teams ?? []).filter((t) => t.event_id === ev.id);
  if (!saved.length) return { teams: autoTeams(s, ev), manual: false };
  const nums = [...new Set(saved.map((t) => t.team))].sort((a, b) => a - b);
  const key = (t: { member_id?: string | null; guest?: string | null }) => (t.guest ? guestKey(t.guest) : t.member_id!);
  const out = s.attendance.filter((a) => a.event_id === ev.id && a.status === 'abgesagt').map((a) => a.member_id);
  return {
    teams: nums.map((n) => saved.filter((t) => t.team === n && !out.includes(t.member_id ?? '')).map(key)).filter((t) => t.length),
    manual: true,
  };
}

export const guestKey = (name: string) => 'gast:' + name;
export const isGuestKey = (k: string) => k.startsWith('gast:');
/** Anzeigename für Mitglieds-ID oder Gast-Schlüssel */
export const playerName = (s: Snapshot, k: string) =>
  isGuestKey(k) ? `${k.slice(5)} (Gast)` : (s.accounts ?? s.members).find((m) => m.id === k)?.name ?? '?';

/** Platz in der Wertung: Gäste vor einem Mitglied zählen nicht (Einzel-WM). Doppel-WM: unverändert */
export const scoredPlace = (s: Snapshot, ev: ClubEvent, place: number) => {
  if (isDouble(s, ev)) return place;
  const gp = Object.values(ev.guest_places ?? {});
  return place - gp.filter((g) => g < place).length;
};

/** Name mit Titel, z. B. „Otto (Schatzmeister)“ */
export const withTitle = (m: { name: string; title?: string | null }) => (m.title ? `${m.name} (${m.title})` : m.name);

/** Kassenstand = Kassenbuch (inkl. Übertrag) + bezahlte Strafen */
export const cashBalance = (s: Snapshot) => sum(s.fines.filter((f) => f.paid)) + (s.cash ?? []).reduce((a, c) => a + Number(c.amount), 0);

/** Geburtstag YYYY-MM-DD plausibel? */
export const validBirthday = (d: string | null | undefined) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= '1920-01-01' && d <= new Date().toISOString().slice(0, 10);

/** „01.08.“ bzw. „01.08.1998“ */
export const fmtBirthday = (d: string, withYear = false) => {
  const [y, m, t] = d.split('-');
  return `${t}.${m}.${withYear ? y : ''}`;
};

/** Tage bis zum nächsten Geburtstag (0 = heute) */
export const daysToBirthday = (d: string, today = new Date()) => {
  const [, m, t] = d.split('-').map(Number);
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  let next = new Date(today.getFullYear(), m - 1, t);
  if (next < base) next = new Date(today.getFullYear() + 1, m - 1, t);
  return Math.round((next.getTime() - base.getTime()) / 86400000);
};

/** Alter, das jemand an seinem nächsten (bzw. heutigen) Geburtstag erreicht */
export const nextAge = (d: string, today = new Date()) => {
  const next = new Date(today.getFullYear(), today.getMonth(), today.getDate() + daysToBirthday(d, today));
  return next.getFullYear() - Number(d.slice(0, 4));
};

/** Abstimmung „Spieler der WM“ läuft bis 2 Tage nach dem Abschließen */
export const voteDeadline = (e: ClubEvent) => {
  const start = e.closed_at ? new Date(e.closed_at) : new Date(`${e.date}T${e.time || '16:00'}`);
  return new Date(start.getTime() + 2 * 86400000);
};
export const voteOpen = (e: ClubEvent, now = new Date()) => e.status === 'geschlossen' && now < voteDeadline(e);

/** wer bei der Abstimmung wählbar ist: wer platziert wurde, sonst alle Teilnehmer */
export const voteCandidates = (s: Snapshot, eventId: string) => {
  const placed = new Set(s.placements.filter((p) => p.event_id === eventId).map((p) => p.member_id));
  const list = placed.size ? s.members.filter((m) => placed.has(m.id)) : participants(s, eventId);
  return list;
};

/** Gewinner einer beendeten Abstimmung (bei Gleichstand mehrere) */
export const voteWinners = (s: Snapshot, eventId: string) => {
  const rows = (s.voteResults ?? []).filter((r) => r.event_id === eventId);
  const max = Math.max(0, ...rows.map((r) => r.votes));
  return { max, members: max ? rows.filter((r) => r.votes === max).map((r) => s.members.find((m) => m.id === r.member_id)).filter((m): m is Member => !!m) : [] };
};

/** Abwesenheit: wer nicht da war (und nicht passiv ist), zahlt den Ø aller Strafen der Anwesenden */
export const ABSENCE_NAME = 'Abwesenheit (Ø der Anwesenden)';
export function absenceFines(s: Snapshot, eventId: string) {
  const placed = s.placements.filter((p) => p.event_id === eventId).map((p) => p.member_id);
  const yes = s.attendance.filter((a) => a.event_id === eventId && a.status === 'dabei').map((a) => a.member_id);
  const withFines = s.fines.filter((f) => f.event_id === eventId && f.kind !== 'abwesend').map((f) => f.member_id);
  const present = new Set(placed.length ? [...placed, ...withFines] : [...yes, ...withFines]);
  const ids = s.members.filter((m) => present.has(m.id)).map((m) => m.id);
  const total = s.fines.filter((f) => f.event_id === eventId && f.kind !== 'abwesend' && present.has(f.member_id)).reduce((a, f) => a + Number(f.amount), 0);
  const avg = ids.length ? Math.round((total / ids.length) * 100) / 100 : 0;
  const absent = s.members.filter((m) => !m.is_passive && !m.is_hidden && !present.has(m.id));
  return { avg, presentCount: ids.length, absent, list: avg > 0 ? absent.map((m) => ({ member_id: m.id, amount: avg })) : [] };
}
