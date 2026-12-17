import { useState } from 'react';
import { useApp } from '../state';
import type { Nav } from '../nav';
import { Avatar, Back, Header, Seg } from '../components/ui';
import { ITrophy } from '../components/Icons';
import type { ClubEvent, Snapshot } from '../types';
import { eventLabel, isDouble, money, parseDate, playerName, pointsFor, ranking, scoredPlace, sortEvents, sum, teamsFor, visibleFines, withTitle, wmNumber } from '../util';

// Auswahl merken, wenn man in eine Detailseite und zurück geht
let keepYear: number | null = null;
let keepView: 'rang' | 'wms' | 'strafen' = 'rang';

export function StatistikPage({ nav }: { nav: Nav }) {
  const { data, me } = useApp();
  const years = [...new Set([...data.events.map((e) => parseDate(e.date).getFullYear()), ...(data.history ?? []).map((h) => h.year)])].sort((a, b) => b - a);
  const closedYears = years.filter((y) => data.events.some((e) => e.status === 'geschlossen' && parseDate(e.date).getFullYear() === y) || (data.history ?? []).some((h) => h.year === y));
  const [year, setYearS] = useState(keepYear ?? closedYears[0] ?? years[years.length - 1] ?? new Date().getFullYear());
  const [v, setVS] = useState<'rang' | 'wms' | 'strafen'>(keepView);
  const setYear = (y: number) => { keepYear = y; setYearS(y); };
  const setV = (x: 'rang' | 'wms' | 'strafen') => { keepView = x; setVS(x); };

  return (
    <>
      <Header title="Statistik" onAvatar={() => nav({ tab: 'mehr', view: 'profil' })} />
      <Seg value={v} onChange={setV} options={[['rang', 'Rangliste'], ['wms', 'WMs'], ['strafen', 'Strafen']]} />
      <div className="chips">
        {years.map((y) => <button key={y} className={'chip ' + (y === year ? 'on' : '')} onClick={() => setYear(y)}>{y}</button>)}
      </div>
      {v === 'rang' ? <Rangliste year={year} meId={me.id} nav={nav} /> : v === 'wms' ? <WmList year={year} nav={nav} /> : <FineStats year={year} isAdmin={me.is_admin} />}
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

  const years = [...new Set(data.events.filter((e) => e.status === 'geschlossen').map((e) => parseDate(e.date).getFullYear()))].sort((a, b) => b - a);
  if (!years.includes(year)) years.unshift(year);
  const wms = closedWms(data, year);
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

      <div className="stat-grid">
        <div className="stat"><b>{myRow?.points ?? 0}</b><span>Punkte{(data.history ?? []).some((h) => h.year === year && h.name.toLowerCase() === m.name.toLowerCase()) ? ' (inkl. vor der App)' : ''}</span></div>
        <div className="stat"><b>{played.length}/{wms.length}</b><span>WMs gespielt</span></div>
        <div className="stat"><b>{avgPlace != null ? fmt1(avgPlace) : '–'}</b><span>Ø Platz</span></div>
        <div className="stat"><b>{played.length ? Math.min(...played.map((r) => r.place!)) + '.' : '–'}</b><span>Bester Platz</span></div>
        <div className="stat"><b>{played.filter((r) => r.place === 1).length}</b><span>Siege</span></div>
        <div className="stat"><b>{played.filter((r) => r.place! <= 3).length}</b><span>Podest (Top 3)</span></div>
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
      <p className="muted small">Aus der Zeit vor der App gibt es nur die Jahressummen, keine einzelnen WMs.{onRoster ? ' Sobald er sich registriert, erscheinen hier auch seine Platzierungen je WM.' : ''}</p>
      <div className="list">
        {rows.map((h) => (
          <div className="item" key={h.year}>
            <div className="grow"><div className="title">{h.year}</div><div className="sub">{h.evenings} {h.evenings === 1 ? 'Abend' : 'Abende'} · Ø {h.evenings ? (h.points / h.evenings).toLocaleString('de-DE', { maximumFractionDigits: 1 }) : '0'} Punkte</div></div>
            <b>{h.points} P</b>
          </div>
        ))}
        {!rows.length && <div className="item muted">Keine Daten.</div>}
      </div>
    </>
  );
}
