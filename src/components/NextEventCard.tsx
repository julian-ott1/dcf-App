import { useApp } from '../state';
import type { ClubEvent } from '../types';
import { eventLabel, daysUntil, fmtLong, inDays, initials } from '../util';
import { ICheck, IX } from './Icons';

export function NextEventCard({ ev, onOpen }: { ev: ClubEvent; onOpen?: () => void }) {
  const { data, me, api, run } = useApp();
  const att = data.attendance.filter((a) => a.event_id === ev.id);
  const yes = att.filter((a) => a.status === 'dabei');
  const no = att.filter((a) => a.status === 'abgesagt');
  const open = data.members.filter((m) => !m.is_passive && !att.some((a) => a.member_id === m.id)).length;
  const mine = att.find((a) => a.member_id === me.id)?.status;
  const names = yes.map((a) => data.members.find((m) => m.id === a.member_id)?.name ?? '?');
  const live = ev.status === 'laufend';

  return (
    <div className="card hero">
      <div className="row-between">
        <span className="eyebrow">{live ? 'Läuft · ' : ''}{eventLabel(data, ev)}</span>
        <span className="pill">{live ? 'live' : inDays(daysUntil(ev.date))}</span>
      </div>
      <div className="big-date" onClick={onOpen}>{fmtLong(ev.date)}</div>
      <div className="muted" style={{ fontSize: 19 }}>{ev.time} Uhr</div>
      {names.length > 0 && (
        <div className="stack">
          {names.slice(0, 6).map((n, i) => <div key={i} className="avatar">{initials(n)}</div>)}
          {names.length > 6 && <div className="avatar">+{names.length - 6}</div>}
        </div>
      )}
      <div style={{ marginTop: names.length ? 0 : 16 }}>
        <b>{yes.length} dabei</b> <span className="muted">· {no.length} abgesagt · {open} offen</span>
      </div>
      {!live && !me.is_hidden && (
        <div className="btn-row">
          <button className={'btn ' + (mine === 'dabei' ? 'green' : '')} onClick={() => run(() => api.setAttendance(ev.id, mine === 'dabei' ? null : 'dabei'))}>
            <ICheck size={20} /> Bin dabei
          </button>
          <button className={'btn ' + (mine === 'abgesagt' ? 'danger' : '')} onClick={() => run(() => api.setAttendance(ev.id, mine === 'abgesagt' ? null : 'abgesagt'))}>
            <IX size={20} /> Absagen
          </button>
        </div>
      )}
    </div>
  );
}
