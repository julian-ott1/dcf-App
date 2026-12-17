import { useState } from 'react';
import { useApp } from '../state';
import type { ClubEvent } from '../types';
import { averagesBefore, teamsFor } from '../util';
import { Sheet } from './ui';
import { ask } from './dialog';

const fmt = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 });

/** Teams der Doppel-WM: automatisch nach Punkteschnitt (Bester + Schlechtester …), von Admins anpassbar */
export function TeamsCard({ ev }: { ev: ClubEvent }) {
  const { data, me, api, run } = useApp();
  const [edit, setEdit] = useState(false);
  const { teams, manual } = teamsFor(data, ev);
  const avg = averagesBefore(data, ev);
  const name = (id: string) => data.members.find((m) => m.id === id)?.name ?? '?';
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
              <div className="sub">Ø {t.map((id) => fmt(avg.get(id)?.avg ?? 0)).join(' / ')} Punkte pro Abend</div>
            </div>
          </div>
        ))}
        {teams.length === 0 && <div className="item muted">Noch keine Zusagen.</div>}
      </div>
      {me.is_admin && !closed && (
        <div className="btn-row" style={{ marginTop: 0 }}>
          <button className="btn sm" onClick={() => setEdit(true)}>Teams anpassen</button>
          {manual && <button className="btn sm" onClick={async () => (await ask('Teams wieder automatisch einteilen?')) && run(() => api.saveTeams(ev.id, null))}>Automatisch einteilen</button>}
        </div>
      )}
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
  const people = data.members.filter((m) => map[m.id] || yes.includes(m.id) || !m.is_passive);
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
      <button className="btn primary block" disabled={bad.length > 0} onClick={() => run(() => api.saveTeams(ev.id, Object.entries(map).map(([member_id, team]) => ({ member_id, team })))).then(onClose)}>Teams speichern</button>
    </Sheet>
  );
}
