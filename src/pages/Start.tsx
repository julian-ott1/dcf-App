import { useApp } from '../state';
import type { Nav } from '../nav';
import { Header } from '../components/ui';
import { NextEventCard } from '../components/NextEventCard';
import { ICheck, IDart, IWallet } from '../components/Icons';
import { cashBalance, daysToBirthday, nextAge, eventLabel, fmtLong, lastClosedEvent, money, nextEvent, paypalLink, sortEvents, sum, visibleFines } from '../util';

export function StartPage({ nav }: { nav: Nav }) {
  const { data, me } = useApp();
  const next = nextEvent(data);
  const myOpen = visibleFines(data, false).filter((f) => f.member_id === me.id && !f.paid);
  const openSum = sum(myOpen);
  const kasse = cashBalance(data);
  const last = lastClosedEvent(data);
  const pay = paypalLink(data.settings.paypal_me, openSum);
  const adminEvent = sortEvents(data.events).find((e) => e.status === 'laufend') ?? next;

  return (
    <>
      <Header title={`Hallo ${me.name}`} onAvatar={() => nav({ tab: 'mehr', view: 'profil' })} />

      {me.is_admin && adminEvent && (
        <button className="btn primary block" style={{ marginBottom: 16 }} onClick={() => nav({ tab: 'start', view: 'abend', id: adminEvent.id })}>
          <IDart size={22} /> {!me.is_super ? 'Strafen vergeben' : adminEvent.status === 'laufend' ? 'Laufenden Abend verwalten' : 'Abend verwalten (Admin)'}
        </button>
      )}

      <Birthdays />

      {!me.is_hidden && !me.birthday && (
        <button className="card banner" style={{ width: '100%', textAlign: 'left' }} onClick={() => nav({ tab: 'mehr', view: 'profil' })}>
          🎂 Bitte trag noch deinen Geburtstag im Profil ein.
        </button>
      )}

      {next ? <NextEventCard ev={next} onOpen={() => nav({ tab: 'termine', view: 'event', id: next.id })} /> : <div className="card muted">Keine Termine geplant.</div>}

      {!me.is_hidden && <div className="card row-between">
        <div>
          <div className="muted">Deine Strafen</div>
          {openSum > 0 ? (
            <div className="amount" style={{ fontSize: 26, marginTop: 4 }}>{money(openSum)} offen</div>
          ) : (
            <div className="ok-text" style={{ fontSize: 26, marginTop: 4, display: 'flex', alignItems: 'center', gap: 8 }}><ICheck /> Alles bezahlt</div>
          )}
        </div>
        {openSum > 0 && pay ? (
          <a className="btn primary" href={pay} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>Jetzt bezahlen</a>
        ) : (
          <button className="btn ghost" onClick={() => nav({ tab: 'strafen', view: 'member', id: me.id })}>Ansehen</button>
        )}
      </div>}

      <button className="card row-between" style={{ width: '100%' }} onClick={() => nav({ tab: 'mehr', view: 'kasse' })}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div className="icon-box" style={{ background: 'rgba(95,208,104,.15)', color: 'var(--green)' }}><IWallet size={22} /></div>
          <span style={{ fontSize: 18, fontWeight: 600 }}>Kassenstand</span>
        </div>
        <b style={{ fontSize: 26 }}>{money(kasse)}</b>
      </button>

      {last && <LastEvening id={last.id} nav={nav} />}
    </>
  );
}

/** Geburtstage heute und in den nächsten 7 Tagen */
function Birthdays() {
  const { data } = useApp();
  const soon = data.members
    .filter((m) => m.birthday)
    .map((m) => ({ m, days: daysToBirthday(m.birthday!), age: nextAge(m.birthday!) }))
    .filter((x) => x.days <= 7)
    .sort((a, b) => a.days - b.days);
  if (!soon.length) return null;
  return (
    <div className="card">
      {soon.map(({ m, days, age }) => (
        <div key={m.id} style={{ padding: '2px 0' }}>
          🎂 {days === 0 ? <><b>{m.name}</b> hat heute Geburtstag und wird {age}!</> : <><b>{m.name}</b> wird {days === 1 ? 'morgen' : `in ${days} Tagen`} {age}.</>}
        </div>
      ))}
    </div>
  );
}

function LastEvening({ id, nav }: { id: string; nav: Nav }) {
  const { data } = useApp();
  const ev = data.events.find((e) => e.id === id)!;
  const top = data.placements.filter((p) => p.event_id === id).sort((a, b) => a.place - b.place).slice(0, 3);
  const name = (mid: string) => data.members.find((m) => m.id === mid)?.name ?? '?';
  const medals = ['🥇', '🥈', '🥉'];
  return (
    <>
      <div className="section-title">Letzte Dart-WM</div>
      <button className="list" style={{ width: '100%', textAlign: 'left' }} onClick={() => nav({ tab: 'termine', view: 'event', id })}>
        <div className="item"><div className="grow"><div className="title">{eventLabel(data, ev)}</div><div className="sub">{fmtLong(ev.date)} · abgeschlossen</div></div><span className="chev">›</span></div>
        {top.map((p) => (
          <div className="item" key={p.member_id}><span style={{ fontSize: 22 }}>{medals[p.place - 1] ?? p.place}</span><div className="grow title">{name(p.member_id)}</div><span className="muted">Platz {p.place}</span></div>
        ))}
      </button>
    </>
  );
}
