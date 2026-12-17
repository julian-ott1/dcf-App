import { useApp } from '../state';
import type { ClubEvent } from '../types';
import { eventLabel, daysUntil, fmtLong, inDays } from '../util';
import { ICheck, IX } from './Icons';
import { notify } from './dialog';

export function NextEventCard({ ev, onOpen }: { ev: ClubEvent; onOpen?: () => void }) {
  const { data, me, api, run } = useApp();
  const att = data.attendance.filter((a) => a.event_id === ev.id);
  const yes = att.filter((a) => a.status === 'dabei');
  const no = att.filter((a) => a.status === 'abgesagt');
  const open = data.members.filter((m) => !m.is_passive && !att.some((a) => a.member_id === m.id)).length;
  const mine = att.find((a) => a.member_id === me.id)?.status;
  const nameOf = (id: string) => data.members.find((m) => m.id === id)?.name;
  const yesNames = yes.map((a) => nameOf(a.member_id)).filter((n): n is string => !!n).sort((a, b) => a.localeCompare(b));
  const noNames = no.map((a) => nameOf(a.member_id)).filter((n): n is string => !!n).sort((a, b) => a.localeCompare(b));
  const any = yesNames.length + noNames.length > 0;
  const live = ev.status === 'laufend';
  const editLive = () => {
    const t = window.prompt('Live-Link der Dart-WM (z. B. von 3K Darts) einfügen.\nLeer lassen = Link entfernen.', ev.live_url ?? '');
    if (t === null) return;
    const url = t.trim();
    if (url && !/^https:\/\/\S+$/i.test(url)) return void notify('Bitte einen vollständigen Link einfügen, der mit https:// beginnt.');
    run(() => api.setLiveUrl(ev.id, url || null));
  };

  return (
    <div className="card hero">
      <div className="row-between">
        <span className="eyebrow">{live ? 'Läuft · ' : ''}{eventLabel(data, ev)}</span>
        <span className="pill">{live ? 'live' : inDays(daysUntil(ev.date))}</span>
      </div>
      <div className="big-date" onClick={onOpen}>{fmtLong(ev.date)}</div>
      <div className="muted" style={{ fontSize: 19 }}>{ev.time} Uhr</div>
      {any && (
        <div className="rsvp-names">
          {yesNames.map((n) => <span key={'y' + n} className="rsvp yes">✓ {n}</span>)}
          {noNames.map((n) => <span key={'n' + n} className="rsvp no">✕ {n}</span>)}
        </div>
      )}
      <div style={{ marginTop: any ? 0 : 16 }}>
        <b className="ok-text">{yes.length} dabei</b> <span className="muted">·</span> <b style={{ color: 'var(--red)' }}>{no.length} abgesagt</b> <span className="muted">· {open} offen</span>
      </div>
      {ev.live_url && (
        <a className="btn live block" href={ev.live_url} target="_blank" rel="noreferrer">
          <span className="live-dot" /> Live verfolgen
        </a>
      )}
      {me.is_admin && (
        <button className="back" style={{ marginTop: 10 }} onClick={() => editLive()}>
          {ev.live_url ? 'Live-Link ändern' : '+ Live-Link eintragen'}
        </button>
      )}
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
