import { createClient } from '@supabase/supabase-js';
import type { Backend, Snapshot } from '../types';
import { ABSENCE_NAME, placeFee, placeFeeName, slug } from '../util';

const url = import.meta.env.VITE_SUPABASE_URL as string;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
const sb = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } });

/** Supabase braucht intern eine E-Mail. Mitglieder melden sich nur mit Name + Passwort an. */
const loginEmail = (name: string) => `${slug(name)}@mitglied.dcf-frohnhausen.de`;

const check = <T,>(r: { data: T; error: { message: string } | null }) => {
  if (r.error) throw new Error(r.error.message);
  return r.data;
};

const myId = async () => (await sb.auth.getSession()).data.session?.user.id ?? null;

export const supabaseBackend: Backend = {
  mode: 'live',
  currentUserId: myId,
  async signIn(name, password) {
    const r = await sb.auth.signInWithPassword({ email: loginEmail(name), password });
    if (r.error) throw new Error('Name oder Passwort falsch.');
  },
  async signUp(name, password, invite, birthday) {
    if (!slug(name)) throw new Error('Bitte einen Namen eingeben.');
    const r = await sb.auth.signUp({ email: loginEmail(name), password, options: { data: { name: name.trim(), invite, birthday } } });
    if (r.error) {
      if (/already/i.test(r.error.message)) throw new Error('Diesen Namen gibt es schon.');
      if (/invite|einladung|database error/i.test(r.error.message))
        throw new Error('Registrierung nicht möglich. Entweder ist der Einladungslink ungültig oder der Name steht nicht auf der Mitgliederliste. Bitte genau den Namen nehmen, den der Admin vorgegeben hat (z. B. „Herres“).');
      throw new Error(r.error.message);
    }
    if (!r.data.session) await this.signIn(name, password);
  },
  async signOut() {
    await sb.auth.signOut();
  },
  async load(): Promise<Snapshot> {
    const [members, events, attendance, catalog, fines, placements, settings, roster, history, teams, cash, posts, myVotes, voteResults, throws, historyWms] = await Promise.all([
      sb.from('profiles').select('*').order('name'),
      sb.from('events').select('*').order('date'),
      sb.from('attendance').select('event_id,member_id,status'),
      sb.from('fine_catalog').select('*'),
      sb.from('fines').select('*').order('created_at'),
      sb.from('placements').select('event_id,member_id,place'),
      sb.rpc('get_settings').maybeSingle(),
      sb.from('member_roster').select('*').order('name'),
      sb.from('history_stats').select('year,name,points,evenings'),
      sb.from('event_teams').select('*'),
      sb.from('cash_entries').select('id,date,amount,note').order('date'),
      sb.from('board_posts').select('*').order('created_at', { ascending: false }).limit(50),
      sb.from('wm_votes').select('event_id,member_id'),
      sb.rpc('get_vote_results'),
      sb.from('throws').select('*').order('created_at'),
      sb.from('history_wm').select('year,wm,name,points'),
    ]);
    return {
      members: check(members) ?? [],
      events: (check(events) ?? []).map((e: { time: string }) => ({ ...e, time: e.time.slice(0, 5) })),
      attendance: check(attendance) ?? [],
      catalog: (check(catalog) ?? []).map((c: { amount: number | string }) => ({ ...c, amount: Number(c.amount) })),
      fines: (check(fines) ?? []).map((f: { amount: number | string }) => ({ ...f, amount: Number(f.amount) })),
      placements: check(placements) ?? [],
      settings: check(settings) ?? { paypal_me: '', invite_code: '' },
      roster: roster.error ? undefined : roster.data,
      history: history.error ? [] : history.data,
      teams: teams.error ? [] : teams.data,
      posts: posts.error ? [] : posts.data,
      throws: throws.error ? [] : throws.data,
      historyWms: historyWms.error ? [] : historyWms.data,
      myVotes: myVotes.error ? [] : myVotes.data,
      voteResults: voteResults.error ? [] : (voteResults.data as { event_id: string; member_id: string; votes: number | string }[]).map((r) => ({ ...r, votes: Number(r.votes) })),
      cash: cash.error ? [] : cash.data.map((c: { amount: number | string }) => ({ ...c, amount: Number(c.amount) })),
    } as Snapshot;
  },
  async setAttendance(eventId, status) {
    const id = await myId();
    if (status) check(await sb.from('attendance').upsert({ event_id: eventId, member_id: id, status }));
    else check(await sb.from('attendance').delete().match({ event_id: eventId, member_id: id }));
  },
  async addFine(eventId, memberId, item) {
    check(await sb.from('fines').insert({ event_id: eventId, member_id: memberId, name: item.name, amount: item.amount }));
  },
  async addThrow(eventId, memberId, kind, score) {
    check(await sb.from('throws').insert({ event_id: eventId, member_id: memberId, kind, score }));
  },
  async deleteThrow(id) {
    check(await sb.from('throws').delete().eq('id', id));
  },
  async deleteFine(id) {
    check(await sb.from('fines').delete().eq('id', id));
  },
  async setFinesPaid(ids, paid) {
    check(await sb.from('fines').update({ paid }).in('id', ids));
  },
  async saveCatalogItem(item) {
    if (item.id) check(await sb.from('fine_catalog').update(item).eq('id', item.id));
    else check(await sb.from('fine_catalog').insert(item));
  },
  async deleteCatalogItem(id) {
    check(await sb.from('fine_catalog').delete().eq('id', id));
  },
  async setAbsenceFines(eventId, list) {
    check(await sb.from('fines').delete().match({ event_id: eventId, kind: 'abwesend' }));
    if (list.length)
      check(await sb.from('fines').insert(list.map((x) => ({ event_id: eventId, member_id: x.member_id, name: ABSENCE_NAME, amount: x.amount, kind: 'abwesend' }))));
  },
  async savePlacements(eventId, list, guestPlaces) {
    if (guestPlaces) check(await sb.from('events').update({ guest_places: guestPlaces }).eq('id', eventId));
    check(await sb.from('placements').delete().eq('event_id', eventId));
    if (list.length) check(await sb.from('placements').insert(list.map((p) => ({ member_id: p.member_id, place: p.place, event_id: eventId }))));
    // Platzierungsgebühren neu berechnen
    check(await sb.from('fines').delete().match({ event_id: eventId, kind: 'platz' }));
    const fees = list
      .filter((p) => placeFee(p.fee_place ?? p.place) > 0)
      .map((p) => ({ event_id: eventId, member_id: p.member_id, name: placeFeeName(p.fee_place ?? p.place), amount: placeFee(p.fee_place ?? p.place), kind: 'platz' }));
    if (fees.length) check(await sb.from('fines').insert(fees));
  },
  async setEventStatus(eventId, status) {
    check(await sb.from('events').update({ status }).eq('id', eventId));
  },
  async saveTeams(eventId, list) {
    check(await sb.from('event_teams').delete().eq('event_id', eventId));
    if (list?.length)
      check(
        await sb.from('event_teams').insert(
          list.map((t) => (t.id.startsWith('gast:') ? { event_id: eventId, guest: t.id.slice(5), team: t.team } : { event_id: eventId, member_id: t.id, team: t.team })),
        ),
      );
  },
  async setLiveUrl(eventId, url) {
    const r = await sb.rpc('set_live_url', { ev: eventId, url });
    if (r.error) throw new Error('Live-Link speichern ging nicht: ' + r.error.message);
  },
  async setGuests(eventId, guests) {
    check(await sb.from('events').update({ guests }).eq('id', eventId));
  },
  async setEventDouble(eventId, isDouble) {
    check(await sb.from('events').update({ is_double: isDouble }).eq('id', eventId));
  },
  async saveEvent(ev) {
    if (ev.id) check(await sb.from('events').update(ev).eq('id', ev.id));
    else check(await sb.from('events').insert(ev));
  },
  async setAdmin(memberId, isAdmin) {
    check(await sb.from('profiles').update({ is_admin: isAdmin }).eq('id', memberId));
  },
  async setHidden(memberId, hidden) {
    check(await sb.from('profiles').update({ is_hidden: hidden }).eq('id', memberId));
  },
  async saveRosterEntry(e) {
    check(await sb.from('member_roster').upsert({ name: e.name.trim(), is_admin: e.is_admin }));
  },
  async deleteRosterEntry(name) {
    check(await sb.from('member_roster').delete().eq('name', name));
  },
  async setSuper(memberId, isSuper) {
    check(await sb.from('profiles').update({ is_super: isSuper, ...(isSuper ? { is_admin: true } : {}) }).eq('id', memberId));
  },
  async setMyPhoto(photo) {
    const id = await myId();
    if (!photo) {
      await sb.storage.from('avatars').remove([`${id}.jpg`]);
      check(await sb.from('profiles').update({ avatar_url: null }).eq('id', id));
      return;
    }
    const bucket = sb.storage.from('avatars');
    const opts = { contentType: 'image/jpeg', cacheControl: '60' };
    let up = await bucket.upload(`${id}.jpg`, photo, opts);
    // Foto gibt es schon: ersetzen
    if (up.error && /exist|duplicate|409/i.test(up.error.message + ((up.error as { statusCode?: string }).statusCode ?? '')))
      up = await bucket.update(`${id}.jpg`, photo, opts);
    if (up.error) throw new Error('Foto hochladen ging nicht: ' + up.error.message);
    const url = sb.storage.from('avatars').getPublicUrl(`${id}.jpg`).data.publicUrl + '?v=' + Date.now();
    check(await sb.from('profiles').update({ avatar_url: url }).eq('id', id));
  },
  async addPost(text) {
    check(await sb.from('board_posts').insert({ text, author_id: await myId() }));
  },
  async deletePost(id) {
    check(await sb.from('board_posts').delete().eq('id', id));
  },
  async vote(eventId, memberId) {
    const r = await sb.from('wm_votes').upsert({ event_id: eventId, voter_id: await myId(), member_id: memberId });
    if (r.error) throw new Error('Abstimmen nicht möglich. Vielleicht ist die Abstimmung schon beendet.');
  },
  async setMyBirthday(birthday) {
    check(await sb.from('profiles').update({ birthday }).eq('id', await myId()));
  },
  async setCanDeleteFines(memberId, allowed) {
    check(await sb.from('profiles').update({ can_delete_fines: allowed }).eq('id', memberId));
  },
  async setTitle(memberId, title) {
    check(await sb.from('profiles').update({ title }).eq('id', memberId));
  },
  async saveCash(e) {
    if (e.id) check(await sb.from('cash_entries').update({ date: e.date, amount: e.amount, note: e.note }).eq('id', e.id));
    else check(await sb.from('cash_entries').insert({ date: e.date, amount: e.amount, note: e.note }));
  },
  async deleteCash(id) {
    check(await sb.from('cash_entries').delete().eq('id', id));
  },
  async setPassive(memberId, passive) {
    check(await sb.from('profiles').update({ is_passive: passive }).eq('id', memberId));
  },
  async renameMe(name) {
    check(await sb.from('profiles').update({ name }).eq('id', await myId()));
  },
  async changePassword(password) {
    const r = await sb.auth.updateUser({ password });
    if (r.error) throw new Error(r.error.message);
  },
  async saveSettings(s) {
    check(await sb.from('settings').update(s).eq('id', 1));
  },
};
