import { useState } from 'react';
import { useApp } from '../state';
import type { Nav } from '../nav';
import { Header, Seg } from '../components/ui';
import { ITrophy } from '../components/Icons';
import { money, parseDate, ranking, sum, visibleFines, withTitle } from '../util';

export function StatistikPage({ nav }: { nav: Nav }) {
  const { data, me } = useApp();
  const years = [...new Set([...data.events.map((e) => parseDate(e.date).getFullYear()), ...(data.history ?? []).map((h) => h.year)])].sort((a, b) => b - a);
  const closedYears = years.filter((y) => data.events.some((e) => e.status === 'geschlossen' && parseDate(e.date).getFullYear() === y) || (data.history ?? []).some((h) => h.year === y));
  const [year, setYear] = useState(closedYears[0] ?? years[years.length - 1] ?? new Date().getFullYear());
  const [v, setV] = useState<'rang' | 'strafen'>('rang');

  return (
    <>
      <Header title="Statistik" onAvatar={() => nav({ tab: 'mehr', view: 'profil' })} />
      <Seg value={v} onChange={setV} options={[['rang', 'Rangliste'], ['strafen', 'Strafen-Statistik']]} />
      <div className="chips">
        {years.map((y) => <button key={y} className={'chip ' + (y === year ? 'on' : '')} onClick={() => setYear(y)}>{y}</button>)}
      </div>
      {v === 'rang' ? <Rangliste year={year} meId={me.id} /> : <FineStats year={year} isAdmin={me.is_admin} />}
    </>
  );
}

function Rangliste({ year, meId }: { year: number; meId: string }) {
  const { data } = useApp();
  const rows = ranking(data, year);
  const max = Math.max(1, ...rows.map((r) => r.points));
  const leader = rows[0];
  const played = data.events.filter((e) => e.status === 'geschlossen' && parseDate(e.date).getFullYear() === year).length;
  const hasHist = (data.history ?? []).some((h) => h.year === year);
  if (!played && !hasHist) return <div className="card muted">Für {year} gibt es noch keine abgeschlossenen Dart-WMs.</div>;
  return (
    <>
      <div className="card hero">
        <div className="row-between"><span className="eyebrow">Rangliste {year}</span><span style={{ color: 'var(--accent)' }}><ITrophy size={40} /></span></div>
        <div className="big-date" style={{ fontSize: 34 }}>{leader.name}</div>
        <b style={{ fontSize: 22 }}>{leader.points} Punkte</b>
        <div className="muted small" style={{ marginTop: 8 }}>
          {played > 0 && `${played} Dart-WM${played > 1 ? 's' : ''} in der App`}{played > 0 && hasHist && ' · '}{hasHist && 'inkl. Stand vor der App'}
        </div>
      </div>
      <div className="list">
        {rows.map((r, i) => (
          <div className="item" key={r.key} style={{ alignItems: 'flex-start', opacity: r.former ? 0.6 : 1 }}>
            <span className="muted" style={{ width: 24, fontSize: 17, paddingTop: 1 }}>{i + 1}</span>
            <div className="grow">
              <div className="row-between"><span className={'title ' + (r.memberId === meId ? 'me' : '')}>{r.memberId ? withTitle(data.members.find((m) => m.id === r.memberId)!) : r.name}{r.memberId === meId ? ' · du' : ''}{r.former ? ' (ehemalig)' : ''}</span><b style={{ fontSize: 18 }}>{r.points}</b></div>
              <div className="bar"><i style={{ width: `${(r.points / max) * 100}%` }} /></div>
              <div className="sub">{r.evenings} {r.evenings === 1 ? 'Abend' : 'Abende'} · Ø {r.evenings ? (r.points / r.evenings).toLocaleString('de-DE', { maximumFractionDigits: 1 }) : '0'}{r.wins ? ` · ${r.wins} Siege` : ''}</div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function FineStats({ year, isAdmin }: { year: number; isAdmin: boolean }) {
  const { data } = useApp();
  const evIds = new Set(data.events.filter((e) => parseDate(e.date).getFullYear() === year).map((e) => e.id));
  const fines = visibleFines(data, isAdmin).filter((f) => evIds.has(f.event_id));
  if (!fines.length) return <div className="card muted">Für {year} gibt es noch keine Strafen.</div>;
  const perMember = data.members.map((m) => ({ m, fs: fines.filter((f) => f.member_id === m.id) })).sort((a, b) => sum(b.fs) - sum(a.fs));
  const max = Math.max(1, ...perMember.map((x) => sum(x.fs)));
  const perType = Object.entries(
    fines.filter((f) => f.kind !== 'platz').reduce<Record<string, { n: number; total: number }>>((acc, f) => {
      acc[f.name] ??= { n: 0, total: 0 };
      acc[f.name].n++;
      acc[f.name].total += f.amount;
      return acc;
    }, {}),
  ).sort((a, b) => b[1].n - a[1].n);
  return (
    <>
      <div className="card hero">
        <span className="eyebrow">Strafen {year}</span>
        <div className="big-date">{money(sum(fines))}</div>
        <div className="muted">{fines.length} Strafen insgesamt</div>
      </div>
      <div className="section-title">Pro Mitglied</div>
      <div className="list">
        {perMember.map(({ m, fs }) => (
          <div className="item" key={m.id}>
            <div className="grow">
              <div className="row-between"><span className="title">{m.name}</span><b>{money(sum(fs))}</b></div>
              <div className="bar"><i style={{ width: `${(sum(fs) / max) * 100}%`, background: 'var(--red)' }} /></div>
            </div>
          </div>
        ))}
      </div>
      <div className="section-title">Häufigste Strafen</div>
      <div className="list">
        {perType.map(([name, s]) => (
          <div className="item" key={name}><div className="grow title">{name}</div><span className="muted">{s.n}× · {money(s.total)}</span></div>
        ))}
      </div>
    </>
  );
}
