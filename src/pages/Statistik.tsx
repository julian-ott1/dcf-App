import { useState } from 'react';
import { useApp } from '../state';
import type { Nav } from '../nav';
import { Avatar, Back, Header, Seg } from '../components/ui';
import { ITrophy } from '../components/Icons';
import type { ClubEvent, Snapshot } from '../types';
import { ask } from '../components/dialog';
import { eventLabel, isDouble, money, parseDate, playerName, pointsFor, ranking, scoredPlace, sortEvents, sum, teamsFor, visibleFines, withTitle, wmNumber } from '../util';

// Auswahl merken, wenn man in eine Detailseite und zurück geht
let keepYear: number | null = null;
let keepView: 'rang' | 'wms' | 'rekorde' | 'strafen' = 'rang';

export function StatistikPage({ nav }: { nav: Nav }) {
  const { data, me } = useApp();
  const years = [...new Set([...data.events.map((e) => parseDate(e.date).getFullYear()), ...(data.history ?? []).map((h) => h.year)])].sort((a, b) => b - a);
  const closedYears = years.filter((y) => data.events.some((e) => e.status === 'geschlossen' && parseDate(e.date).getFullYear() === y) || (data.history ?? []).some((h) => h.year === y));
  const [year, setYearS] = useState(keepYear ?? closedYears[0] ?? years[years.length - 1] ?? new Date().getFullYear());
  const [v, setVS] = useState<'rang' | 'wms' | 'rekorde' | 'strafen'>(keepView);
  const setYear = (y: number) => { keepYear = y; setYearS(y); };
  const setV = (x: 'rang' | 'wms' | 'rekorde' | 'strafen') => { keepView = x; setVS(x); };

  return (
    <>
      <Header title="Statistik" onAvatar={() => nav({ tab: 'mehr', view: 'profil' })} />
      <Seg value={v} onChange={setV} options={[['rang', 'Rangliste'], ['wms', 'WMs'], ['rekorde', 'Rekorde'], ['strafen', 'Strafen']]} />
      <div className="chips">
        {years.map((y) => <button key={y} className={'chip ' + (y === year ? 'on' : '')} onClick={() => setYear(y)}>{y}</button>)}
      </div>
      {v === 'rang' ? <Rangliste year={year} meId={me.id} nav={nav} /> : v === 'wms' ? <WmList year={year} nav={nav} /> : v === 'rekorde' ? <Rekorde year={year} nav={nav} /> : <FineStats year={year} isAdmin={me.is_admin} />}
    </>
  );
}

function Rangliste({ year, meId, nav }: { year: number; meId: string; nav: Nav }) {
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
      <p className="muted small">Der Balken zeigt die Punkte im Vergleich zum Ersten (voller Balken = Spitzenreiter). Tippe einen Namen an für die Details.</p>
      <div className="list">
        {rows.map((r, i) => (
          <button className="item" key={r.key} onClick={() => nav({ tab: 'statistik', view: 'spieler', id: `${r.memberId ?? 'h-' + r.name}:${year}` })} style={{ alignItems: 'flex-start', opacity: r.former ? 0.6 : 1, width: '100%', textAlign: 'left' }}>
            <span className="muted" style={{ width: 24, fontSize: 17, paddingTop: 1 }}>{i + 1}</span>
            <div className="grow">
              <div className="row-between"><span className={'title ' + (r.memberId === meId ? 'me' : '')}>{r.memberId ? withTitle(data.members.find((m) => m.id === r.memberId)!) : r.name}{r.memberId === meId ? ' · du' : ''}{r.former ? ' (ehemalig)' : ''}</span><b style={{ fontSize: 18 }}>{r.points}</b></div>
              <div className="bar"><i style={{ width: `${(r.points / max) * 100}%` }} /></div>
              <div className="sub">{r.evenings} {r.evenings === 1 ? 'Abend' : 'Abende'} · Ø {r.evenings ? (r.points / r.evenings).toLocaleString('de-DE', { maximumFractionDigits: 1 }) : '0'}{r.wins ? ` · ${r.wins} Siege` : ''}</div>
            </div>
            <span className="chev" style={{ alignSelf: 'center' }}>›</span>
          </button>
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

// ---------------------------------------------------------------------------
// Einzelne WMs und Spieler-Verlauf

const monthName = (d: string) => parseDate(d).toLocaleDateString('de-DE', { month: 'long' });
const dateShort = (d: string) => parseDate(d).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
const medal = (p: number) => (p === 1 ? '🥇' : p === 2 ? '🥈' : p === 3 ? '🥉' : '');

/** abgeschlossene WMs eines Jahres, älteste zuerst */
const closedWms = (s: Snapshot, year: number) =>
  sortEvents(s.events).filter((e) => e.status === 'geschlossen' && parseDate(e.date).getFullYear() === year);

/** Ergebnis einer WM: gewertete Plätze der Mitglieder (Gäste herausgerechnet) */
function results(s: Snapshot, ev: ClubEvent) {
  const dbl = isDouble(s, ev);
  return s.placements
    .filter((p) => p.event_id === ev.id)
    .map((p) => {
      const place = scoredPlace(s, ev, p.place);
      return { memberId: p.member_id, place, points: pointsFor(place, dbl) };
    })
    .sort((a, b) => a.place - b.place);
}

/** Teampartner bei einer Doppel-WM */
function partnerOf(s: Snapshot, ev: ClubEvent, memberId: string) {
  if (!isDouble(s, ev)) return null;
  const team = teamsFor(s, ev).teams.find((t) => t.includes(memberId));
  const other = team?.find((k) => k !== memberId);
  return other ? playerName(s, other) : null;
}

function WmList({ year, nav }: { year: number; nav: Nav }) {
  const { data } = useApp();
  const wms = closedWms(data, year).reverse();
  if (!wms.length && histWms(data, year).length) return <HistWmList year={year} nav={nav} />;
  if (!wms.length) return <div className="card muted">Für {year} gibt es noch keine abgeschlossenen Dart-WMs in der App. Sobald die erste WM abgeschlossen ist, steht sie hier.</div>;
  return (
    <div className="list">
      {wms.map((e) => {
        const r = results(data, e);
        const podium = isDouble(data, e)
          ? [1, 2, 3].map((pl) => ({ pl, names: r.filter((x) => x.place === pl).map((x) => data.members.find((m) => m.id === x.memberId)?.name ?? '?') })).filter((x) => x.names.length)
          : r.slice(0, 3).map((x) => ({ pl: x.place, names: [data.members.find((m) => m.id === x.memberId)?.name ?? '?'] }));
        return (
          <button className="item" key={e.id} onClick={() => nav({ tab: 'statistik', view: 'wm', id: e.id })} style={{ width: '100%', textAlign: 'left', alignItems: 'flex-start' }}>
            <div className="grow">
              <div className="row-between"><span className="title">{eventLabel(data, e)}</span><span className="muted small">{monthName(e.date)} · {dateShort(e.date)}</span></div>
              <div className="sub" style={{ marginTop: 4 }}>
                {podium.length ? podium.map((x) => `${medal(x.pl)} ${x.names.join(' & ')}`).join('   ') : 'Noch keine Platzierungen'}
              </div>
            </div>
            <span className="chev" style={{ alignSelf: 'center' }}>›</span>
          </button>
        );
      })}
    </div>
  );
}

export function WmDetail({ id, nav }: { id: string; nav: Nav }) {
  const { data, me } = useApp();
  const ev = data.events.find((e) => e.id === id);
  if (!ev) return <Back onClick={() => nav({ tab: 'statistik' })} label="Statistik" />;
  const r = results(data, ev);
  const dbl = isDouble(data, ev);
  const guests = Object.entries(ev.guest_places ?? {});
  return (
    <>
      <Back onClick={() => nav({ tab: 'statistik' })} label="Statistik" />
      <div className="card hero">
        <span className="eyebrow">{monthName(ev.date)} {parseDate(ev.date).getFullYear()}</span>
        <div className="big-date" style={{ fontSize: 30 }}>{eventLabel(data, ev)}</div>
        <div className="muted">{parseDate(ev.date).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })} · {r.length} {dbl ? 'Spieler in Teams' : 'Spieler'}</div>
      </div>
      <div className="section-title">Platzierungen</div>
      <div className="list">
        {r.map((x) => {
          const m = data.members.find((mm) => mm.id === x.memberId);
          const partner = partnerOf(data, ev, x.memberId);
          return (
            <button className="item" key={x.memberId} onClick={() => nav({ tab: 'statistik', view: 'spieler', id: `${x.memberId}:${parseDate(ev.date).getFullYear()}` })} style={{ width: '100%', textAlign: 'left' }}>
              <span style={{ width: 34, fontSize: 17 }}>{medal(x.place) || <span className="muted">{x.place}.</span>}</span>
              <Avatar name={m?.name ?? '?'} id={m?.id} size={34} />
              <div className="grow">
                <div className={'title ' + (x.memberId === me.id ? 'me' : '')}>{m?.name ?? 'Ehemaliges Mitglied'}</div>
                {partner && <div className="sub">mit {partner}</div>}
              </div>
              <b>{x.points} P</b>
              <span className="chev">›</span>
            </button>
          );
        })}
        {!r.length && <div className="item muted">Noch keine Platzierungen eingetragen.</div>}
      </div>
      {guests.length > 0 && <p className="muted small">Gäste (ohne Wertung): {guests.map(([n, p]) => `${n} (${p}.)`).join(', ')}</p>}
    </>
  );
}

export function SpielerDetail({ id, nav }: { id: string; nav: Nav }) {
  const { data, me } = useApp();
  const [memberId, y] = id.split(':');
  const [year, setYear] = useState(Number(y) || new Date().getFullYear());
  const m = data.members.find((x) => x.id === memberId);
  if (!m && memberId.startsWith('h-')) return <HistoryPlayer name={memberId.slice(2)} nav={nav} />;
  if (!m) return <Back onClick={() => nav({ tab: 'statistik' })} label="Statistik" />;

  const years = [...new Set([...data.events.filter((e) => e.status === 'geschlossen').map((e) => parseDate(e.date).getFullYear()), ...histYearsOf(data, m.name), ...(data.history ?? []).filter((h) => sameName(h.name, m.name)).map((h) => h.year)])].sort((a, b) => b - a);
  if (!years.includes(year)) years.unshift(year);
  const wms = closedWms(data, year);
  const histYear = !wms.length && histWms(data, year).length > 0;
  const rows = wms.map((e) => {
    const r = results(data, e).find((x) => x.memberId === m.id);
    return { e, place: r?.place ?? null, points: r?.points ?? 0, field: results(data, e).length, partner: r ? partnerOf(data, e, m.id) : null };
  });
  const played = rows.filter((r) => r.place != null);
  const rank = ranking(data, year);
  const myRank = rank.findIndex((r) => r.memberId === m.id) + 1;
  const myRow = rank.find((r) => r.memberId === m.id);
  const avgPlace = played.length ? played.reduce((a, r) => a + r.place!, 0) / played.length : null;
  const fmt1 = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 });

  return (
    <>
      <Back onClick={() => nav({ tab: 'statistik' })} label="Statistik" />
      <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <Avatar name={m.name} id={m.id} size={64} />
        <div className="grow">
          <div style={{ fontSize: 22, fontWeight: 700 }}>{withTitle(m)}{m.id === me.id ? ' · du' : ''}</div>
          <div className="muted">{myRank ? `${myRank}. Platz in der Rangliste ${year}` : `Noch keine Wertung ${year}`}</div>
        </div>
      </div>
      <div className="chips">
        {years.map((yy) => <button key={yy} className={'chip ' + (yy === year ? 'on' : '')} onClick={() => setYear(yy)}>{yy}</button>)}
      </div>

      {histYear ? <HistPlayerYear name={m.name} year={year} nav={nav} /> : <>
      <div className="stat-grid">
        <div className="stat"><b>{myRow?.points ?? 0}</b><span>Punkte{(data.history ?? []).some((h) => h.year === year && h.name.toLowerCase() === m.name.toLowerCase()) ? ' (inkl. vor der App)' : ''}</span></div>
        <div className="stat"><b>{played.length}/{wms.length}</b><span>WMs gespielt</span></div>
        <div className="stat"><b>{avgPlace != null ? fmt1(avgPlace) : '–'}</b><span>Ø Platz</span></div>
        <div className="stat"><b>{played.length ? Math.min(...played.map((r) => r.place!)) + '.' : '–'}</b><span>Bester Platz</span></div>
        <div className="stat"><b>{played.filter((r) => r.place === 1).length}</b><span>Siege</span></div>
        <div className="stat"><b>{played.filter((r) => r.place! <= 3).length}</b><span>Podest (Top 3)</span></div>
        <div className="stat"><b>{yearThrows(data, year).filter((t) => t.member_id === m.id && t.kind === '180').length}</b><span>180er</span></div>
        <div className="stat"><b>{Math.max(0, ...yearThrows(data, year).filter((t) => t.member_id === m.id && t.kind === 'hf').map((t) => t.score ?? 0)) || '–'}</b><span>Höchstes Finish</span></div>
      </div>

      {wms.length > 0 ? (
        <>
          <div className="section-title">Platzierungen im Jahresverlauf</div>
          <p className="muted small" style={{ marginTop: -6 }}>Unten die Nummer der WM, Platz 1 ist oben.</p>
          <PlaceChart rows={rows.map((r) => ({ label: `${wmNumber(data, r.e) ?? ''}.`, place: r.place }))} />
          <div className="list">
            {rows.slice().reverse().map((r) => (
              <button className="item" key={r.e.id} onClick={() => nav({ tab: 'statistik', view: 'wm', id: r.e.id })} style={{ width: '100%', textAlign: 'left' }}>
                <div className="grow">
                  <div className="title">{eventLabel(data, r.e)}</div>
                  <div className="sub">{monthName(r.e.date)} · {dateShort(r.e.date)}{r.partner ? ` · mit ${r.partner}` : ''}</div>
                </div>
                {r.place != null ? (
                  <div style={{ textAlign: 'right' }}><b>{medal(r.place)} {r.place}. Platz</b><div className="muted small">{r.points} Punkte</div></div>
                ) : (
                  <span className="muted">nicht dabei</span>
                )}
                <span className="chev">›</span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className="card muted">Für {year} gibt es noch keine abgeschlossenen Dart-WMs in der App.</div>
      )}
      </>}
      <YearsOverview name={m.name} memberId={m.id} current={year} onPick={(yy) => { setYear(yy); window.scrollTo(0, 0); }} />
    </>
  );
}

/** einfacher Verlauf: Platz 1 oben, Lücken = nicht dabei */
function PlaceChart({ rows }: { rows: { label: string; place: number | null }[] }) {
  const W = 340, H = 150, padL = 26, padB = 22, padT = 10;
  const maxP = Math.max(4, ...rows.map((r) => r.place ?? 0));
  const step = rows.length > 1 ? (W - padL - 10) / (rows.length - 1) : 0;
  const x = (i: number) => padL + (rows.length > 1 ? i * step : (W - padL) / 2);
  const y = (p: number) => padT + ((p - 1) / (maxP - 1)) * (H - padT - padB);
  const ticks = [1, Math.round((maxP + 1) / 2), maxP].filter((v, i, a) => a.indexOf(v) === i);
  const segs: string[] = [];
  let cur = '';
  rows.forEach((r, i) => {
    if (r.place == null) { if (cur) segs.push(cur); cur = ''; return; }
    cur += `${cur ? 'L' : 'M'}${x(i)},${y(r.place)} `;
  });
  if (cur) segs.push(cur);
  return (
    <div className="card" style={{ padding: '12px 8px' }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Platzierungen im Jahresverlauf">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W - 4} y1={y(t)} y2={y(t)} stroke="rgba(255,255,255,.08)" />
            <text x={padL - 6} y={y(t) + 4} fontSize="11" fill="var(--muted)" textAnchor="end">{t}.</text>
          </g>
        ))}
        {segs.map((d, i) => <path key={i} d={d} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" />)}
        {rows.map((r, i) => (
          <g key={i}>
            {r.place != null ? <circle cx={x(i)} cy={y(r.place)} r="5" fill={r.place <= 3 ? '#f5c542' : 'var(--accent)'} /> : <text x={x(i)} y={H - padB - 4} fontSize="11" fill="var(--muted)" textAnchor="middle">–</text>}
            <text x={x(i)} y={H - 6} fontSize="10" fill="var(--muted)" textAnchor="middle">{r.label}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}

/** Spieler, die nur im Stand vor der App vorkommen (ehemalig oder noch nicht registriert) */
function HistoryPlayer({ name, nav }: { name: string; nav: Nav }) {
  const { data } = useApp();
  const rows = (data.history ?? []).filter((h) => h.name.toLowerCase() === name.toLowerCase()).sort((a, b) => b.year - a.year);
  const onRoster = (data.roster ?? []).some((r) => r.name.toLowerCase() === name.toLowerCase());
  return (
    <>
      <Back onClick={() => nav({ tab: 'statistik' })} label="Statistik" />
      <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <Avatar name={name} size={64} />
        <div className="grow">
          <div style={{ fontSize: 22, fontWeight: 700 }}>{name}</div>
          <div className="muted">{onRoster ? 'Noch nicht in der App registriert' : 'Ehemaliges Mitglied'}</div>
        </div>
      </div>
      <p className="muted small">Aus der Zeit vor der App gibt es meist nur die Jahressummen.{onRoster ? ' Sobald er sich registriert, erscheinen hier auch seine Platzierungen je WM.' : ''}</p>
      {rows.length < 2 && <div className="list">
        {rows.map((h) => (
          <div className="item" key={h.year}>
            <div className="grow"><div className="title">{h.year}</div><div className="sub">{h.evenings} {h.evenings === 1 ? 'Abend' : 'Abende'} · Ø {h.evenings ? (h.points / h.evenings).toLocaleString('de-DE', { maximumFractionDigits: 1 }) : '0'} Punkte</div></div>
            <b>{h.points} P</b>
          </div>
        ))}
        {!rows.length && <div className="item muted">Keine Daten.</div>}
      </div>}
      <YearsOverview name={name} current={0} />
      {histYearsOf(data, name).map((y) => (
        <div key={y}>
          <div className="section-title">{y} je WM</div>
          <HistPlayerYear name={name} year={y} nav={nav} />
        </div>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// Rekorde / Ehrentafel

const yearThrows = (s: Snapshot, year: number) => {
  const ids = new Set(s.events.filter((e) => parseDate(e.date).getFullYear() === year).map((e) => e.id));
  return (s.throws ?? []).filter((t) => ids.has(t.event_id));
};

/** WM-Siege: gewerteter Platz 1 bei abgeschlossenen WMs (Doppel: beide Teampartner) */
const winsIn = (s: Snapshot, year: number) => {
  const count = new Map<string, number>();
  for (const e of closedWms(s, year)) for (const r of results(s, e)) if (r.place === 1) count.set(r.memberId, (count.get(r.memberId) ?? 0) + 1);
  return count;
};

type RecRow = { memberId: string; value: number; sub?: string };

function RecordCard({ icon, title, unit, rows, empty, nav, year }: { icon: string; title: string; unit: (n: number) => string; rows: RecRow[]; empty: string; nav: Nav; year: number }) {
  const { data, me } = useApp();
  const [all, setAll] = useState(false);
  const top = rows[0]?.value;
  const shown = all ? rows : rows.slice(0, 5);
  return (
    <div className="card">
      <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>{icon} {title}</div>
      {!rows.length && <div className="muted">{empty}</div>}
      {shown.map((r, i) => {
        const m = data.members.find((x) => x.id === r.memberId);
        const place = rows.findIndex((x) => x.value === r.value) + 1;
        return (
          <button key={r.memberId + i} className="item" style={{ width: '100%', textAlign: 'left', padding: '8px 0', background: 'none' }} onClick={() => nav({ tab: 'statistik', view: 'spieler', id: `${r.memberId}:${year}` })}>
            <span style={{ width: 30, fontSize: 17 }}>{r.value === top ? '🏆' : <span className="muted">{place}.</span>}</span>
            <Avatar name={m?.name ?? '?'} id={m?.id} size={32} />
            <div className="grow">
              <div className={'title ' + (r.memberId === me.id ? 'me' : '')}>{m?.name ?? 'Ehemaliges Mitglied'}</div>
              {r.sub && <div className="sub">{r.sub}</div>}
            </div>
            <b>{unit(r.value)}</b>
          </button>
        );
      })}
      {rows.length > 5 && <button className="back" onClick={() => setAll(!all)}>{all ? 'Weniger' : `Alle ${rows.length} anzeigen`}</button>}
    </div>
  );
}

function Rekorde({ year, nav }: { year: number; nav: Nav }) {
  const { data, me, api, run } = useApp();
  const th = yearThrows(data, year);
  const evName = (id: string) => { const e = data.events.find((x) => x.id === id); return e ? eventLabel(data, e) : ''; };

  const c180 = new Map<string, number>();
  th.filter((t) => t.kind === '180').forEach((t) => c180.set(t.member_id, (c180.get(t.member_id) ?? 0) + 1));
  const rows180: RecRow[] = [...c180].map(([memberId, value]) => ({ memberId, value })).sort((a, b) => b.value - a.value);

  // höchstes High Finish je Spieler
  const bestHf = new Map<string, { value: number; ev: string }>();
  th.filter((t) => t.kind === 'hf' && t.score).forEach((t) => {
    const cur = bestHf.get(t.member_id);
    if (!cur || t.score! > cur.value) bestHf.set(t.member_id, { value: t.score!, ev: t.event_id });
  });
  const rowsHf: RecRow[] = [...bestHf].map(([memberId, x]) => ({ memberId, value: x.value, sub: evName(x.ev) })).sort((a, b) => b.value - a.value);

  const rowsWins: RecRow[] = [...winsIn(data, year)].map(([memberId, value]) => ({ memberId, value })).sort((a, b) => b.value - a.value);

  return (
    <>
      <p className="muted small">Rekorde {year}. Gezählt wird alles, was am Abend über „180“ und „High Finish“ eingetragen wird, und jeder 1. Platz einer WM.</p>
      <RecordCard icon="🎯" title="Meiste 180er" unit={(n) => `${n}×`} rows={rows180} empty="Noch keine 180 geworfen." nav={nav} year={year} />
      <RecordCard icon="🔥" title="Höchstes High Finish" unit={(n) => String(n)} rows={rowsHf} empty="Noch kein High Finish eingetragen." nav={nav} year={year} />
      <RecordCard icon="🏆" title="Meiste WM-Siege" unit={(n) => `${n}×`} rows={rowsWins} empty="Noch keine WM abgeschlossen." nav={nav} year={year} />
      {me.is_super && th.length > 0 && (
        <details className="card">
          <summary className="muted">Alle Einträge ({th.length}) · falsche löschen</summary>
          <div className="list" style={{ marginTop: 10 }}>
            {th.slice().reverse().map((t) => (
              <div className="item" key={t.id}>
                <div className="grow">
                  <div className="title">{t.kind === '180' ? '180' : `High Finish ${t.score}`} · {data.members.find((m) => m.id === t.member_id)?.name ?? '?'}</div>
                  <div className="sub">{evName(t.event_id)}</div>
                </div>
                <button className="btn danger sm" onClick={async () => (await ask('Diesen Eintrag aus den Rekorden löschen? Die Strafen bleiben bestehen.')) && run(() => api.deleteThrow(t.id))}>✕</button>
              </div>
            ))}
          </div>
        </details>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// WMs aus der Zeit vor der App (Punkte je WM, z. B. 2021)

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const histYearsOf = (s: Snapshot, name: string) =>
  [...new Set((s.historyWms ?? []).filter((h) => sameName(h.name, name) && h.points > 0).map((h) => h.year))].sort((a, b) => b - a);

/** WMs eines Jahres: Teilnehmer (Punkte > 0) mit Platz nach Punkten */
function histWms(s: Snapshot, year: number) {
  const rows = (s.historyWms ?? []).filter((h) => h.year === year && h.points > 0);
  const nums = [...new Set(rows.map((h) => h.wm))].sort((a, b) => a - b);
  return nums.map((wm) => {
    const list = rows.filter((h) => h.wm === wm).sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
    return { wm, list: list.map((h) => ({ ...h, place: list.findIndex((x) => x.points === h.points) + 1 })) };
  });
}

/** Spielerseite: Mitglied (id) oder nur aus der Historie (h-Name) */
const playerRoute = (s: Snapshot, name: string, year: number) => {
  const m = s.members.find((x) => sameName(x.name, name));
  return `${m ? m.id : 'h-' + name}:${year}`;
};

function HistWmList({ year, nav }: { year: number; nav: Nav }) {
  const { data } = useApp();
  const wms = histWms(data, year).reverse();
  return (
    <>
      <p className="muted small">WMs aus der Zeit vor der App: Punkte je WM, wie sie damals vergeben wurden.</p>
      <div className="list">
        {wms.map(({ wm, list }) => (
          <button className="item" key={wm} onClick={() => nav({ tab: 'statistik', view: 'hwm', id: `${year}:${wm}` })} style={{ width: '100%', textAlign: 'left', alignItems: 'flex-start' }}>
            <div className="grow">
              <div className="row-between"><span className="title">{wm}. WM {year}</span><span className="muted small">{list.length} Spieler</span></div>
              <div className="sub" style={{ marginTop: 4 }}>{list.filter((x) => x.place <= 3).map((x) => `${medal(x.place)} ${x.name}`).join('   ')}</div>
            </div>
            <span className="chev" style={{ alignSelf: 'center' }}>›</span>
          </button>
        ))}
      </div>
    </>
  );
}

export function HistWmDetail({ id, nav }: { id: string; nav: Nav }) {
  const { data, me } = useApp();
  const [y, w] = id.split(':').map(Number);
  const wm = histWms(data, y).find((x) => x.wm === w);
  return (
    <>
      <Back onClick={() => nav({ tab: 'statistik' })} label="Statistik" />
      <div className="card hero">
        <span className="eyebrow">{y} · vor der App</span>
        <div className="big-date" style={{ fontSize: 30 }}>{w}. WM {y}</div>
        <div className="muted">{wm?.list.length ?? 0} Spieler</div>
      </div>
      <div className="section-title">Ergebnis</div>
      <div className="list">
        {(wm?.list ?? []).map((x) => {
          const m = data.members.find((mm) => sameName(mm.name, x.name));
          return (
            <button className="item" key={x.name} onClick={() => nav({ tab: 'statistik', view: 'spieler', id: playerRoute(data, x.name, y) })} style={{ width: '100%', textAlign: 'left' }}>
              <span style={{ width: 34, fontSize: 17 }}>{medal(x.place) || <span className="muted">{x.place}.</span>}</span>
              <Avatar name={x.name} id={m?.id} size={34} />
              <div className="grow"><div className={'title ' + (m?.id === me.id ? 'me' : '')}>{m?.name ?? x.name}{!m ? ' (ehemalig)' : ''}</div></div>
              <b>{x.points} P</b>
              <span className="chev">›</span>
            </button>
          );
        })}
      </div>
    </>
  );
}

/** Verlauf eines Spielers in einem Jahr vor der App */
function HistPlayerYear({ name, year, nav }: { name: string; year: number; nav: Nav }) {
  const { data } = useApp();
  const wms = histWms(data, year);
  const rows = wms.map(({ wm, list }) => {
    const r = list.find((x) => sameName(x.name, name));
    return { wm, place: r?.place ?? null, points: r?.points ?? 0, field: list.length };
  });
  const played = rows.filter((r) => r.place != null);
  const total = played.reduce((a, r) => a + r.points, 0);
  const fmt1 = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 2 });
  return (
    <>
      <div className="stat-grid">
        <div className="stat"><b>{total}</b><span>Punkte</span></div>
        <div className="stat"><b>{played.length}/{wms.length}</b><span>WMs gespielt</span></div>
        <div className="stat"><b>{played.length ? fmt1(total / played.length) : '–'}</b><span>Ø Punkte</span></div>
        <div className="stat"><b>{played.length ? Math.min(...played.map((r) => r.place!)) + '.' : '–'}</b><span>Bester Platz</span></div>
        <div className="stat"><b>{played.filter((r) => r.place === 1).length}</b><span>Siege</span></div>
        <div className="stat"><b>{played.filter((r) => r.place! <= 3).length}</b><span>Podest (Top 3)</span></div>
      </div>
      <PlaceChart rows={rows.map((r) => ({ label: `${r.wm}.`, place: r.place }))} />
      <div className="list">
        {rows.slice().reverse().map((r) => (
          <button className="item" key={r.wm} onClick={() => nav({ tab: 'statistik', view: 'hwm', id: `${year}:${r.wm}` })} style={{ width: '100%', textAlign: 'left' }}>
            <div className="grow"><div className="title">{r.wm}. WM {year}</div></div>
            {r.place != null ? (
              <div style={{ textAlign: 'right' }}><b>{medal(r.place)} {r.place}. Platz</b><div className="muted small">{r.points} Punkte</div></div>
            ) : (
              <span className="muted">nicht dabei</span>
            )}
            <span className="chev">›</span>
          </button>
        ))}
      </div>
    </>
  );
}

/** Alle Jahre eines Spielers auf einen Blick (Platz, Punkte, Abende, Ø) */
function YearsOverview({ name, memberId, current, onPick }: { name: string; memberId?: string; current: number; onPick?: (y: number) => void }) {
  const { data } = useApp();
  const years = [...new Set([...(data.history ?? []).map((h) => h.year), ...data.events.filter((e) => e.status === 'geschlossen').map((e) => parseDate(e.date).getFullYear())])].sort((a, b) => b - a);
  const rows = years
    .map((y) => {
      const rk = ranking(data, y);
      const i = rk.findIndex((r) => (memberId && r.memberId === memberId) || sameName(r.name, name));
      return i < 0 || !rk[i].evenings ? null : { y, rank: i + 1, of: rk.filter((r) => r.evenings > 0).length, ...rk[i] };
    })
    .filter((r): r is NonNullable<typeof r> => !!r);
  if (rows.length < 2) return null;
  const max = Math.max(...rows.map((r) => r.points));
  return (
    <>
      <div className="section-title">Alle Jahre</div>
      <div className="list">
        {rows.map((r) => (
          <button className="item" key={r.y} onClick={() => onPick?.(r.y)} disabled={!onPick} style={{ width: '100%', textAlign: 'left', outline: r.y === current && onPick ? '2px solid var(--accent)' : undefined }}>
            <div className="grow">
              <div className="row-between"><span className="title">{r.y} · {r.rank === 1 ? '🏆 ' : ''}{r.rank}. von {r.of}</span><b>{r.points} P</b></div>
              <div className="bar"><i style={{ width: `${(r.points / max) * 100}%` }} /></div>
              <div className="sub">{r.evenings} {r.evenings === 1 ? 'WM' : 'WMs'} · Ø {(r.points / r.evenings).toLocaleString('de-DE', { maximumFractionDigits: 2 })} Punkte</div>
            </div>
          </button>
        ))}
      </div>
      <p className="muted small">2021 und 2022 gab es andere Punkte je Platz (bis zu 25 für den Sieg), deshalb sind die Jahre nur grob vergleichbar.</p>
    </>
  );
}
