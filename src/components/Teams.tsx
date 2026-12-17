import { useState } from 'react';
import { useApp } from '../state';
import type { ClubEvent } from '../types';
import { averagesBefore, guestKey, isGuestKey, playerName, teamsFor } from '../util';
import { Sheet } from './ui';
import { ask } from './dialog';

const fmt = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 });

/** Teams der Doppel-WM: automatisch nach Punkteschnitt (Bester + Schlechtester …), von Admins anpassbar */
export function TeamsCard({ ev }: { ev: ClubEvent }) {
  const { data, me, api, run } = useApp();
  const [edit, setEdit] = useState(false);
  const { teams, manual } = teamsFor(data, ev);
  const avg = averagesBefore(data, ev);
  const name = (id: string) => playerName(data, id);
  const closed = ev.status === 'geschlossen';
  return (
    <>
      <div className="row-between">
        <div className="section-title">Teams</div>
        <span className="muted small">{manual ? 'von Hand angepasst' : 'automatisch'}</span>
      </div>
      {!manual && <p className="muted small" style={{ marginTop: -6 }}>Aus allen Zusagen: Bester Punkteschnitt spielt mit dem schlechtesten, Zweiter mit Vorletztem usw. Ändert sich bei jeder Zu- oder Absage.</p>}
      <div className="list">
        {teams.map((t, i) => (
          <div className="item" key={i}>
            <b style={{ width: 28 }}>{i + 1}</b>
            <div className="grow">
              <div className="title">{t.map(name).join(' & ')}{t.length === 1 && <span className="amount small"> · ohne Partner</span>}</div>
              <div className="sub">Ø {t.map((id) => (isGuestKey(id) ? 'Gast' : fmt(avg.get(id)?.avg ?? 0))).join(' / ')} Punkte pro Abend</div>
            </div>
          </div>
        ))}
        {teams.length === 0 && <div className="item muted">Noch keine Zusagen.</div>}
      </div>
      {me.is_super && !closed && (
        <div className="btn-row" style={{ marginTop: 0 }}>
          <button className="btn sm" onClick={() => setEdit(true)}>Teams anpassen</button>
          {manual && <button className="btn sm" onClick={async () => (await ask('Teams wieder automatisch einteilen?')) && run(() => api.saveTeams(ev.id, null))}>Automatisch einteilen</button>}
        </div>
      )}
      {me.is_super && !closed && <Guests ev={ev} />}
      {edit && <TeamEditor ev={ev} onClose={() => setEdit(false)} />}
    </>
  );
}

function TeamEditor({ ev, onClose }: { ev: ClubEvent; onClose: () => void }) {
  const { data, api, run } = useApp();
  const { teams } = teamsFor(data, ev);
  const init: Record<string, number> = {};
  teams.forEach((t, i) => t.forEach((id) => (init[id] = i + 1)));
  const [map, setMap] = useState(init);
  const yes = data.attendance.filter((a) => a.event_id === ev.id && a.status === 'dabei').map((a) => a.member_id);
  const people = [
    ...data.members.filter((m) => map[m.id] || yes.includes(m.id) || !m.is_passive).map((m) => ({ id: m.id, name: m.name })),
    ...(ev.guests ?? []).map((g) => ({ id: guestKey(g), name: `${g} (Gast)` })),
  ];
  const max = Math.max(teams.length + 1, Math.ceil(people.length / 2));
  const count = (n: number) => Object.values(map).filter((x) => x === n).length;
  const bad = [...new Set(Object.values(map))].filter((n) => count(n) > 2);
  return (
    <Sheet title="Teams anpassen" onClose={onClose}>
      <p className="muted small" style={{ marginTop: 0 }}>Jedem Spieler eine Teamnummer geben. Wer nicht dabei ist, bekommt „–“.</p>
      <div className="list" style={{ background: 'var(--card2)' }}>
        {people.map((m) => (
          <div className="item" key={m.id}>
            <div className="grow title">{m.name}</div>
            <select className="place-select" value={map[m.id] ?? ''} onChange={(e) => setMap((x) => { const c = { ...x }; if (e.target.value) c[m.id] = Number(e.target.value); else delete c[m.id]; return c; })}>
              <option value="">–</option>
              {Array.from({ length: max }, (_, i) => i + 1).map((i) => <option key={i} value={i}>Team {i}</option>)}
            </select>
          </div>
        ))}
      </div>
      {bad.length > 0 && <p className="error">Team {bad.join(', ')} hat mehr als 2 Spieler.</p>}
      <button className="btn primary block" disabled={bad.length > 0} onClick={() => run(() => api.saveTeams(ev.id, Object.entries(map).map(([id, team]) => ({ id, team })))).then(onClose)}>Teams speichern</button>
    </Sheet>
  );
}

/** Gastspieler für diesen Abend (nur für die Teams, keine Punkte/Strafen) */
export function Guests({ ev }: { ev: ClubEvent }) {
  const { api, run } = useApp();
  const [name, setName] = useState('');
  const guests = ev.guests ?? [];
  return (
    <div className="card" style={{ marginTop: 12 }}>
      <b>Gastspieler</b>
      <div className="muted small" style={{ margin: '4px 0 10px' }}>Nur für diesen Abend. Bekommt keine Punkte, keine Strafen und keine Gebühr. Bei einer Doppel-WM füllt er automatisch ein Team ohne Partner auf.</div>
      {guests.map((g) => (
        <div key={g} className="row-between" style={{ padding: '6px 0' }}>
          <span>{g}</span>
          <button className="btn danger sm" onClick={() => run(() => api.setGuests(ev.id, guests.filter((x) => x !== g)))}>✕</button>
        </div>
      ))}
      <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
        <input className="input" placeholder="Name des Gastes" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn primary" disabled={!name.trim() || guests.includes(name.trim())} onClick={() => run(() => api.setGuests(ev.id, [...guests, name.trim()])).then(() => setName(''))}>Hinzufügen</button>
      </div>
    </div>
  );
}
