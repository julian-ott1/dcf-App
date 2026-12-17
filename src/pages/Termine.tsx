import { useState } from 'react';
import { useApp } from '../state';
import { TeamsCard } from '../components/Teams';
import { WmType } from './Abend';
import type { Nav } from '../nav';
import { Avatar, Back, Header, Sheet } from '../components/ui';
import { NextEventCard } from '../components/NextEventCard';
import { BoardCard } from '../components/Board';
import { guestKey, playerName, scoredPlace, wmNumber, eventLabel, isDouble, dayNum, fmtLong, monthShort, money, nextEvent, pointsFor, sortEvents, sum, todayISO, visibleFines, weekdayShort, participants } from '../util';

export function TerminePage({ nav }: { nav: Nav }) {
  const { data, me } = useApp();
  const [showPast, setShowPast] = useState(false);
  const next = nextEvent(data);
  const all = sortEvents(data.events);
  const upcoming = all.filter((e) => e.id !== next?.id && e.status !== 'geschlossen' && e.date >= todayISO());
  const past = all.filter((e) => e.status === 'geschlossen' || e.date < todayISO()).reverse();
  const [adding, setAdding] = useState(false);

  return (
    <>
      <Header title="Termine" onAvatar={() => nav({ tab: 'mehr', view: 'profil' })} />
      {next && <NextEventCard ev={next} onOpen={() => nav({ tab: 'termine', view: 'event', id: next.id })} />}
      <BoardCard />
      <div className="row-between">
        <div className="section-title">{showPast ? 'Vergangen' : 'Danach'}</div>
        <button className="back" onClick={() => setShowPast(!showPast)}>{showPast ? 'Kommende' : 'Vergangene'}</button>
      </div>
      <div className="list">
        {(showPast ? past : upcoming).map((e) => (
          <button className="item" key={e.id} onClick={() => nav({ tab: 'termine', view: 'event', id: e.id })}>
            <div className="date-badge"><b>{dayNum(e.date)}</b><span>{monthShort(e.date)}</span></div>
            <div className="grow"><div className="title">{eventLabel(data, e)}</div><div className="sub">{weekdayShort(e.date)}, {e.time} Uhr{e.status === 'geschlossen' ? ' · abgeschlossen' : ''}</div></div>
            <span className="chev">›</span>
          </button>
        ))}
        {(showPast ? past : upcoming).length === 0 && <div className="item muted">Keine Termine.</div>}
      </div>
      {me.is_super && <button className="btn ghost block" onClick={() => setAdding(true)}>+ Zusatztermin anlegen</button>}
      {adding && <EventForm onClose={() => setAdding(false)} />}
    </>
  );
}

function EventForm({ id, onClose }: { id?: string; onClose: () => void }) {
  const { data, api, run } = useApp();
  const ev = data.events.find((e) => e.id === id);
  const [date, setDate] = useState(ev?.date ?? todayISO());
  const [time, setTime] = useState(ev?.time ?? '16:00');
  const [title, setTitle] = useState(ev?.title ?? 'Dart-WM');
  return (
    <Sheet title={id ? 'Termin bearbeiten' : 'Neuer Termin'} onClose={onClose}>
      <label className="field"><span>Titel</span><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label className="field"><span>Datum</span><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <label className="field"><span>Uhrzeit</span><input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
      <button className="btn primary block" onClick={() => run(() => api.saveEvent({ id, date, time, title })).then(onClose)}>Speichern</button>
    </Sheet>
  );
}

export function EventDetail({ id, nav }: { id: string; nav: Nav }) {
  const { data, me } = useApp();
  const [edit, setEdit] = useState(false);
  const ev = data.events.find((e) => e.id === id);
  if (!ev) return <Back onClick={() => nav({ tab: 'termine' })} />;
  const att = data.attendance.filter((a) => a.event_id === id);
  const places = data.placements.filter((p) => p.event_id === id).sort((a, b) => a.place - b.place);
  const fines = visibleFines(data, me.is_admin).filter((f) => f.event_id === id);
  const byMember = data.members
    .map((m) => ({ m, fs: fines.filter((f) => f.member_id === m.id) }))
    .filter((x) => x.fs.length)
    .sort((a, b) => sum(b.fs) - sum(a.fs));
  const closed = ev.status === 'geschlossen';

  return (
    <>
      <Back onClick={() => nav({ tab: 'termine' })} label="Termine" />
      <div className="card hero">
        <span className="eyebrow">{eventLabel(data, ev)} · {closed ? 'abgeschlossen' : ev.status === 'laufend' ? 'läuft' : 'geplant'}</span>
        <div className="big-date">{fmtLong(ev.date)}</div>
        <div className="muted">{ev.time} Uhr</div>
        {me.is_admin && (
          <div className="btn-row">
            <button className="btn primary sm" onClick={() => nav({ tab: 'start', view: 'abend', id })}>{me.is_super ? 'Abend verwalten' : 'Strafen vergeben'}</button>
            {me.is_super && <button className="btn sm" onClick={() => setEdit(true)}>Bearbeiten</button>}
          </div>
        )}
      </div>
      {me.is_super && wmNumber(data, ev) != null && <WmType eventId={id} disabled={closed} />}

      {isDouble(data, ev) && (closed ? places.length === 0 : true) && <TeamsCard ev={ev} />}

      {places.length > 0 && (
        <>
          <div className="section-title">Platzierungen</div>
          <div className="list">
            {[
              ...places.map((p) => ({ key: p.member_id, place: p.place, guest: false })),
              ...(isDouble(data, ev) ? [] : Object.entries(ev.guest_places ?? {}).map(([g, pl]) => ({ key: guestKey(g), place: pl, guest: true }))),
            ]
              .sort((a, b) => a.place - b.place)
              .map((p) => (
                <div className="item" key={p.key}>
                  <b style={{ width: 28 }}>{p.place}.</b>
                  <div className={'grow title ' + (p.key === me.id ? 'me' : '')} style={{ opacity: p.guest ? 0.6 : 1 }}>{playerName(data, p.key)}</div>
                  <span className="muted">{p.guest ? 'keine Wertung' : closed ? `+${pointsFor(scoredPlace(data, ev, p.place), isDouble(data, ev))} Pkt.` : ''}</span>
                </div>
              ))}
          </div>
        </>
      )}

      {(closed || me.is_admin) && (
        <>
          <div className="section-title">Strafen {fines.length > 0 && <span className="muted small">· {money(sum(fines))}</span>}</div>
          <div className="list">
            {byMember.map(({ m, fs }) => (
              <button className="item" key={m.id} onClick={() => nav({ tab: 'strafen', view: 'member', id: m.id })}>
                <Avatar name={m.name} id={m.id} />
                <div className="grow"><div className="title">{m.name}</div><div className="sub">{fs.map((f) => f.name).join(', ')}</div></div>
                <span className={'amount ' + (fs.every((f) => f.paid) ? 'ok' : '')}>{money(sum(fs))}</span>
              </button>
            ))}
            {byMember.length === 0 && <div className="item muted">Keine Strafen.</div>}
          </div>
        </>
      )}

      <div className="section-title">Teilnahme</div>
      <div className="list">
        {participants(data, id).map((m) => {
          const st = att.find((a) => a.member_id === m.id)?.status;
          return (
            <div className="item" key={m.id}>
              <Avatar name={m.name} id={m.id} />
              <div className="grow title">{m.name}</div>
              <span className={st === 'dabei' ? 'ok-text' : st === 'abgesagt' ? 'amount' : 'muted'} style={{ fontSize: 15 }}>
                {st === 'dabei' ? 'dabei' : st === 'abgesagt' ? 'abgesagt' : 'offen'}
              </span>
            </div>
          );
        })}
      </div>
      {edit && <EventForm id={id} onClose={() => setEdit(false)} />}
    </>
  );
}
