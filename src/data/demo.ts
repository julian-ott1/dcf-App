import type { Backend, CatalogItem, Snapshot, Vote, VoteResult } from '../types';
import { ABSENCE_NAME, generateDates, placeFee, placeFeeName, voteOpen } from '../util';

const KEY = 'dcf-demo-v3';
const USER_KEY = 'dcf-demo-user';
const uid = () => Math.random().toString(36).slice(2, 10);

const NAMES = [
  'Julian', 'Andreas', 'Benni', 'Chris', 'Dennis', 'Eddy', 'Frank', 'Gerd',
  'Heiko', 'Ingo', 'Jens', 'Kai', 'Lars', 'Marco', 'Nico', 'Olli',
];

const S = 'Im Spiel', A = 'Von allen getragen', O = 'Außerhalb des Spiels';
const CATALOG: [string, number, string][] = [
  ['Fehlende Anwesenheit im Spiel (je 5 Min.)', 1.5, S],
  ['Unter 10 Würfe (außer Checkout-Bereich)', 1.5, S],
  ['Pfeil in der Wand', 1.5, S],
  ['Pfeil fällt auf den Boden', 1.5, S],
  ['Falsches Ausbullen (außerhalb Triplekreis)', 1.5, S],
  ['Bullseye beim Ausbullen', 1.5, S],
  ['180 geworfen', 4.5, A],
  ['High Finish geworfen', 1.5, A],
  ['Erster Klogang', 1.5, O],
  ['Zu spätes Erscheinen', 5, O],
  ['Je weitere 15 Min. Verspätung', 1.5, O],
  ['Verlassen nach Gruppenphase', 20, O],
  ['Verlassen nach Viertelfinale', 15, O],
  ['Verlassen nach Halbfinale', 10, O],
  ['Absage ohne Ankündigung', 50, O],
  ['Trikot vergessen', 20, O],
  ['Wanderpokal vergessen', 50, O],
];

function seed(): Snapshot {
  const members = NAMES.map((name, i) => ({ id: uid(), name, is_admin: i < 5, is_super: i === 0, is_treasurer: i === 0, title: i === 0 ? 'Schatzmeister' : null }));
  const events = generateDates().map((date) => ({ id: uid(), date, time: '16:00', title: 'Dart-WM', status: 'geplant' as const }));
  const catalog: CatalogItem[] = CATALOG.map(([name, amount, category], i) => ({ id: uid(), name, amount, active: true, category, for_all: category === A, sort: i }));
  return {
    members,
    events,
    attendance: [],
    catalog,
    fines: [],
    placements: [],
    settings: { paypal_me: '', invite_code: 'DEMO' },
  };
}

// Falls localStorage nicht verfügbar ist (z. B. privater Modus), bleiben die Daten nur im Speicher.
const mem = new Map<string, string>();
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return mem.get(k) ?? null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { mem.set(k, v); } },
  del: (k: string) => { try { localStorage.removeItem(k); } catch { mem.delete(k); } },
};
function read(): Snapshot {
  const raw = store.get(KEY);
  if (raw) return JSON.parse(raw);
  const s = seed();
  store.set(KEY, JSON.stringify(s));
  return s;
}
function write(s: Snapshot) {
  store.set(KEY, JSON.stringify(s));
}
function mutate(fn: (s: Snapshot) => void) {
  const s = read();
  fn(s);
  write(s);
  return Promise.resolve();
}
const me = () => store.get(USER_KEY);

export const demoBackend: Backend = {
  mode: 'demo',
  currentUserId: async () => {
    const id = me();
    return id && read().members.some((m) => m.id === id) ? id : null;
  },
  async signIn(name) {
    const m = read().members.find((x) => x.name.toLowerCase() === name.trim().toLowerCase());
    if (!m) throw new Error('Mitglied nicht gefunden.');
    store.set(USER_KEY, m.id);
  },
  async signUp(name, _pw, _invite, birthday) {
    const id = uid();
    await mutate((s) => s.members.push({ id, name: name.trim(), is_admin: false, birthday }));
    store.set(USER_KEY, id);
  },
  async signOut() {
    store.del(USER_KEY);
  },
  async load() {
    const s = read() as Snapshot & { votesAll?: (Vote & { voter_id: string })[] };
    const all = s.votesAll ?? [];
    const results: VoteResult[] = [];
    for (const e of s.events) {
      if (e.status !== 'geschlossen' || voteOpen(e)) continue;
      const count = new Map<string, number>();
      all.filter((v) => v.event_id === e.id).forEach((v) => count.set(v.member_id, (count.get(v.member_id) ?? 0) + 1));
      count.forEach((votes, member_id) => results.push({ event_id: e.id, member_id, votes }));
    }
    const { votesAll: _x, ...rest } = s;
    return { ...rest, myVotes: all.filter((v) => v.voter_id === me()).map(({ event_id, member_id }) => ({ event_id, member_id })), voteResults: results };
  },
  addPost: (text) => mutate((s) => void (s.posts = [{ id: uid(), author_id: me()!, text, created_at: new Date().toISOString() }, ...(s.posts ?? [])])),
  deletePost: (id) => mutate((s) => void (s.posts = (s.posts ?? []).filter((p) => p.id !== id))),
  vote: (eventId, memberId) =>
    mutate((s) => {
      const x = s as Snapshot & { votesAll?: (Vote & { voter_id: string })[] };
      x.votesAll = (x.votesAll ?? []).filter((v) => !(v.event_id === eventId && v.voter_id === me())).concat({ event_id: eventId, member_id: memberId, voter_id: me()! });
    }),
  setAttendance: (eventId, status) =>
    mutate((s) => {
      const uidMe = me()!;
      s.attendance = s.attendance.filter((a) => !(a.event_id === eventId && a.member_id === uidMe));
      if (status) s.attendance.push({ event_id: eventId, member_id: uidMe, status });
    }),
  addThrow: (eventId, memberId, kind, score) =>
    mutate((s) => void (s.throws = [...(s.throws ?? []), { id: uid(), event_id: eventId, member_id: memberId, kind, score, created_at: new Date().toISOString() }])),
  deleteThrow: (id) => mutate((s) => void (s.throws = (s.throws ?? []).filter((t) => t.id !== id))),
  addFine: (eventId, memberId, item) =>
    mutate((s) =>
      s.fines.push({
        id: uid(),
        event_id: eventId,
        member_id: memberId,
        name: item.name,
        amount: item.amount,
        created_at: new Date().toISOString(),
        paid: false,
      }),
    ),
  deleteFine: (id) => mutate((s) => void (s.fines = s.fines.filter((f) => f.id !== id))),
  setFinesPaid: (ids, paid) => mutate((s) => s.fines.forEach((f) => ids.includes(f.id) && (f.paid = paid))),
  saveCatalogItem: (item) =>
    mutate((s) => {
      if (item.id) s.catalog = s.catalog.map((c) => (c.id === item.id ? { ...c, ...item, id: c.id } : c));
      else s.catalog.push({ ...item, id: uid() });
    }),
  deleteCatalogItem: (id) => mutate((s) => void (s.catalog = s.catalog.filter((c) => c.id !== id))),
  setAbsenceFines: (eventId, list) =>
    mutate((s) => {
      s.fines = s.fines.filter((f) => !(f.event_id === eventId && f.kind === 'abwesend'));
      for (const x of list) s.fines.push({ id: uid(), event_id: eventId, member_id: x.member_id, name: ABSENCE_NAME, amount: x.amount, created_at: new Date().toISOString(), paid: false, kind: 'abwesend' });
    }),
  savePlacements: (eventId, list, guestPlaces) =>
    mutate((s) => {
      if (guestPlaces) s.events.forEach((e) => e.id === eventId && (e.guest_places = guestPlaces));
      s.placements = s.placements.filter((p) => p.event_id !== eventId).concat(list.map((p) => ({ member_id: p.member_id, place: p.place, event_id: eventId })));
      s.fines = s.fines.filter((f) => !(f.event_id === eventId && f.kind === 'platz'));
      for (const p of list)
        if (placeFee(p.fee_place ?? p.place) > 0)
          s.fines.push({ id: uid(), event_id: eventId, member_id: p.member_id, name: placeFeeName(p.fee_place ?? p.place), amount: placeFee(p.fee_place ?? p.place), created_at: new Date().toISOString(), paid: false, kind: 'platz' });
    }),
  setEventStatus: (eventId, status) => mutate((s) => s.events.forEach((e) => { if (e.id === eventId) { e.status = status; e.closed_at = status === 'geschlossen' ? new Date().toISOString() : null; } })),
  saveTeams: (eventId, list) =>
    mutate((s) => {
      s.teams = (s.teams ?? []).filter((t) => t.event_id !== eventId).concat(
        (list ?? []).map((t) => (t.id.startsWith('gast:') ? { event_id: eventId, guest: t.id.slice(5), team: t.team } : { event_id: eventId, member_id: t.id, team: t.team })),
      );
    }),
  setLiveUrl: (eventId, url) => mutate((s) => s.events.forEach((e) => e.id === eventId && (e.live_url = url))),
  setGuests: (eventId, guests) => mutate((s) => s.events.forEach((e) => e.id === eventId && (e.guests = guests))),
  setEventDouble: (eventId, d) => mutate((s) => s.events.forEach((e) => e.id === eventId && (e.is_double = d))),
  saveEvent: (ev) =>
    mutate((s) => {
      if (ev.id) s.events = s.events.map((e) => (e.id === ev.id ? { ...e, ...ev, id: e.id } : e));
      else s.events.push({ ...ev, id: uid(), status: 'geplant' });
    }),
  setAdmin: (memberId, isAdmin) => mutate((s) => s.members.forEach((m) => m.id === memberId && (m.is_admin = isAdmin))),
  setHidden: (memberId, hidden) => mutate((s) => s.members.forEach((m) => m.id === memberId && (m.is_hidden = hidden))),
  saveRosterEntry: (e) =>
    mutate((s) => {
      s.roster = (s.roster ?? []).filter((r) => r.name !== e.name).concat(e);
    }),
  deleteRosterEntry: (name) => mutate((s) => void (s.roster = (s.roster ?? []).filter((r) => r.name !== name))),
  setSuper: (memberId, v) => mutate((s) => s.members.forEach((m) => m.id === memberId && ((m.is_super = v), v && (m.is_admin = true)))),
  async setMyPhoto(photo) {
    const url = photo ? await new Promise<string>((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result as string); fr.readAsDataURL(photo); }) : null;
    await mutate((s) => s.members.forEach((m) => m.id === me() && (m.avatar_url = url)));
  },
  setMyBirthday: (birthday) => mutate((s) => s.members.forEach((m) => m.id === me() && (m.birthday = birthday))),
  setCanDeleteFines: (memberId, allowed) => mutate((s) => s.members.forEach((m) => m.id === memberId && (m.can_delete_fines = allowed))),
  setTitle: (memberId, title) => mutate((s) => s.members.forEach((m) => m.id === memberId && (m.title = title))),
  saveCash: (e) =>
    mutate((s) => {
      s.cash = s.cash ?? [];
      if (e.id) s.cash = s.cash.map((c) => (c.id === e.id ? { ...c, ...e, id: c.id } : c));
      else s.cash.push({ ...e, id: uid() });
    }),
  deleteCash: (id) => mutate((s) => void (s.cash = (s.cash ?? []).filter((c) => c.id !== id))),
  setPassive: (memberId, passive) => mutate((s) => s.members.forEach((m) => m.id === memberId && (m.is_passive = passive))),
  renameMe: (name) => mutate((s) => s.members.forEach((m) => m.id === me() && (m.name = name))),
  changePassword: async () => {},
  saveSettings: (p) => mutate((s) => void (s.settings = { ...s.settings, ...p })),
};

export const resetDemo = () => {
  store.del(KEY);
  store.del(USER_KEY);
};
