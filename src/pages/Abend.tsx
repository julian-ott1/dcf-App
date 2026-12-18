import { ask } from '../components/dialog';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../state';
import type { Nav } from '../nav';
import type { CatalogItem, Member } from '../types';
import { Avatar, Back, Seg, Sheet } from '../components/ui';
import { Guests, TeamsCard } from '../components/Teams';
import { absenceFines, guestKey, isGuestKey, playerName, teamsFor, isDouble, pointsFor, participants, fmtLong, groupCatalog, money, placeFee, sum } from '../util';

export function AbendPage({ id, nav }: { id: string; nav: Nav }) {
  const { data, me, api, run } = useApp();
  const [tab, setTab] = useState<'strafen' | 'platz' | 'summe'>('strafen');
  const [pick, setPick] = useState<Member | null>(null);
  const [allItem, setAllItem] = useState<CatalogItem | null>(null);
  const ev = data.events.find((e) => e.id === id);
  if (!me.is_admin) return <><Back onClick={() => nav({ tab: 'start' })} /><div className="card">Nur für Admins.</div></>;
  if (!ev) return <Back onClick={() => nav({ tab: 'start' })} />;
  const closed = ev.status === 'geschlossen';
  const fines = data.fines.filter((f) => f.event_id === id);
  const att = data.attendance.filter((a) => a.event_id === id);
  const order = (m: Member) => (att.find((a) => a.member_id === m.id)?.status === 'abgesagt' ? 1 : 0);
  const members = [...participants(data, id)].sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name));

  const close = () => {
    const placed = data.placements.filter((p) => p.event_id === id).length;
    const abs = absenceFines(data, id);
    const own = fines.filter((f) => f.kind !== 'abwesend');
    const absText = abs.list.length
      ? `\n\nNicht dabei: ${abs.absent.map((m) => m.name).join(', ')}. Sie zahlen je ${money(abs.avg)} (Ø der Strafen aller ${abs.presentCount} Anwesenden).`
      : '';
    const msg = `Abend vom ${fmtLong(ev.date)} abschließen?\n\n${placed} Platzierungen und ${own.length} Strafen (${money(sum(own))}) werden für alle Mitglieder sichtbar.${absText}`;
    ask(msg, 'Abschließen').then((ok) => {
      if (ok)
        run(async () => {
          await api.setAbsenceFines(id, abs.list);
          await api.setEventStatus(id, 'geschlossen');
        });
    });
  };

  return (
    <>
      <Back onClick={() => nav({ tab: 'start' })} label="Start" />
      <div className="card hero">
        <div className="row-between">
          <span className="eyebrow">Abend verwalten</span>
          <span className="pill">{closed ? 'abgeschlossen' : ev.status === 'laufend' ? 'läuft' : 'geplant'}</span>
        </div>
        <div className="big-date">{fmtLong(ev.date)}</div>
        <div className="muted">{fines.length} Strafen · {money(sum(fines))}</div>
        {me.is_super && <div style={{ marginTop: 16 }}>
          {ev.status === 'geplant' && <button className="btn primary block" onClick={() => run(() => api.setEventStatus(id, 'laufend'))}>Abend starten</button>}
          {ev.status === 'laufend' && (
            <>
              <button className="btn green block" onClick={close}>Abend abschließen</button>
              <button
                className="btn block"
                style={{ marginTop: 10 }}
                onClick={async () => (await ask('Start zurücknehmen? Der Abend steht dann wieder auf „geplant“. Eingetragene Strafen und Platzierungen bleiben erhalten.', 'Zurücknehmen')) && run(() => api.setEventStatus(id, 'geplant'))}
              >
                Start zurücknehmen
              </button>
            </>
          )}
          {closed && (
            <button className="btn block" onClick={async () => (await ask('Abend wieder öffnen? Strafen sind dann für Mitglieder wieder ausgeblendet.')) && run(() => api.setEventStatus(id, 'laufend'))}>
              Abend wieder öffnen
            </button>
          )}
        </div>}
      </div>

      {me.is_super && <WmType eventId={id} disabled={closed} />}

      <Seg value={tab} onChange={setTab} options={me.is_super ? [['strafen', 'Strafen'], ['platz', 'Platzierungen'], ['summe', 'Abrechnung']] : [['strafen', 'Strafen'], ['summe', 'Abrechnung']]} />

      {tab === 'strafen' && (
        <>
          {closed && <div className="banner">Der Abend ist abgeschlossen. Zum Ändern bitte erst wieder öffnen.</div>}
          {!closed && data.catalog.some((c) => c.active && c.for_all) && (
            <>
              <div className="muted small" style={{ margin: '0 2px 8px', fontWeight: 600 }}>Zahlen alle Anwesenden</div>
              <div className="grid2" style={{ marginBottom: 16 }}>
                {data.catalog.filter((c) => c.active && c.for_all).map((c) => (
                  <button key={c.id} className="tile" style={{ background: 'var(--accent-soft)' }} onClick={() => setAllItem(c)}>
                    <div style={{ fontWeight: 600 }}>{c.name}</div>
                    <div className="amount" style={{ fontSize: 15, marginTop: 4 }}>{money(c.amount)} pro Person</div>
                  </button>
                ))}
              </div>
              <div className="muted small" style={{ margin: '0 2px 8px', fontWeight: 600 }}>Strafe für ein Mitglied</div>
            </>
          )}
          <div className="grid2">
            {members.map((m) => {
              const fs = fines.filter((f) => f.member_id === m.id);
              return (
                <button key={m.id} className="tile" disabled={closed} onClick={() => setPick(m)} style={{ opacity: order(m) ? 0.5 : 1 }}>
                  <div style={{ fontWeight: 600 }}>{m.name}</div>
                  <div className={fs.length ? 'amount' : 'muted'} style={{ fontSize: 15, marginTop: 4 }}>{fs.length ? `${money(sum(fs))} · ${fs.length}×` : '–'}</div>
                </button>
              );
            })}
          </div>
          <div className="section-title">Alle Strafen des Abends</div>
          <div className="list">
            {[...fines].reverse().map((f) => (
              <div className="item" key={f.id}>
                <div className="grow"><div className="title">{data.members.find((m) => m.id === f.member_id)?.name}</div><div className="sub">{f.name}</div></div>
                <span className="amount" style={{ fontSize: 16 }}>{money(f.amount)}</span>
                {!closed && (me.is_super || me.can_delete_fines) && <button className="btn danger sm" onClick={() => run(() => api.deleteFine(f.id))}>✕</button>}
              </div>
            ))}
            {fines.length === 0 && <div className="item muted">Noch keine Strafen.</div>}
          </div>
        </>
      )}

      {tab === 'platz' && me.is_super && <Placements eventId={id} disabled={closed} />}

      {tab === 'summe' && <Summary eventId={id} />}

      {allItem && <ForAllSheet item={allItem} eventId={id} onClose={() => setAllItem(null)} />}
      {pick && <FinePicker member={pick} eventId={id} onClose={() => setPick(null)} />}
    </>
  );
}

function FinePicker({ member, eventId, onClose }: { member: Member; eventId: string; onClose: () => void }) {
  const { data, me, api, run } = useApp();
  const [flash, setFlash] = useState<string | null>(null);
  const mine = data.fines.filter((f) => f.event_id === eventId && f.member_id === member.id);
  const add = (itemId: string) => {
    const item = data.catalog.find((c) => c.id === itemId)!;
    run(() => api.addFine(eventId, member.id, item));
    setFlash(item.name);
    setTimeout(() => setFlash(null), 1200);
  };
  return (
    <Sheet title={`Strafe für ${member.name}`} onClose={onClose}>
      {flash && <div className="banner">✓ {flash} hinzugefügt</div>}
      {groupCatalog(data.catalog.filter((c) => c.active && !c.for_all)).map(([cat, items]) => (
        <div key={cat}>
          <div className="muted small" style={{ margin: '12px 2px 8px', fontWeight: 600 }}>{cat}</div>
          <div className="grid2">
            {items.map((c) => (
              <button key={c.id} className="tile" onClick={() => add(c.id)}>
                <div>{c.name}</div>
                <div className="amount" style={{ fontSize: 16, marginTop: 4 }}>{money(c.amount)}</div>
              </button>
            ))}
          </div>
        </div>
      ))}
      {mine.length > 0 && (
        <>
          <div className="section-title" style={{ fontSize: 18 }}>Heute: {money(sum(mine))}</div>
          <div className="list" style={{ background: 'var(--card2)' }}>
            {mine.map((f) => (
              <div className="item" key={f.id}>
                <div className="grow">{f.name}</div>
                <span>{money(f.amount)}</span>
                {(me.is_super || me.can_delete_fines) && <button className="btn danger sm" onClick={() => run(() => api.deleteFine(f.id))}>✕</button>}
              </div>
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}

function Placements({ eventId, disabled }: { eventId: string; disabled: boolean }) {
  const { data, api, run } = useApp();
  const saved = useMemo(
    () => {
      const e = data.events.find((x) => x.id === eventId);
      const g = isDouble(data, e!) ? {} : Object.fromEntries(Object.entries(e?.guest_places ?? {}).map(([n, pl]) => [guestKey(n), pl]));
      return { ...Object.fromEntries(data.placements.filter((p) => p.event_id === eventId).map((p) => [p.member_id, p.place])), ...g };
    },
    [data.placements, data.events, eventId],
  );
  const [places, setPlaces] = useState<Record<string, number>>(saved);
  useEffect(() => {
    setPlaces(saved);
  }, [saved]);
  const ev = data.events.find((e) => e.id === eventId)!;
  const dbl = isDouble(data, ev);
  const teams = dbl ? teamsFor(data, ev).teams : [];
  const guestRows = dbl ? [] : (ev.guests ?? []).map((g) => ({ id: guestKey(g), name: `${g} (Gast)` }));
  const n = dbl ? Math.ceil(participants(data, eventId).length / 2) : participants(data, eventId).length + guestRows.length;
  /** Platz in der Wertung: vor dem Spieler platzierte Gäste zählen nicht */
  const scored = (pl: number) => pl - Object.entries(places).filter(([k, x]) => isGuestKey(k) && x < pl).length;
  const counts: Record<number, number> = {};
  Object.values(places).forEach((p) => (counts[p] = (counts[p] ?? 0) + 1));
  const dupes = Object.entries(counts).filter(([, c]) => c > (dbl ? 2 : 1)).map(([p]) => p);
  const absent = (id: string) => (data.attendance.find((a) => a.event_id === eventId && a.member_id === id)?.status === 'dabei' ? 0 : 1);
  const sorted = [...participants(data, eventId), ...guestRows].sort((a, b) => (places[a.id] ?? 99) - (places[b.id] ?? 99) || absent(a.id) - absent(b.id) || a.name.localeCompare(b.name));
  const dirty = JSON.stringify(places) !== JSON.stringify(saved);

  return (
    <>
      {dbl ? (
        <div className="banner">Doppel-WM: Pro Team einen Platz wählen, beide Spieler bekommen ihn. Platz 1 = je 16 Punkte, Platz 2 = je 14, Platz 3 = je 12 … Die Platzierungsgebühr zahlt jeder Spieler nach dem Platz seines Teams.</div>
      ) : (
      <div className="banner">Platz 1 bis {n} manuell eintragen (Liga oder K.O.). Wer nicht dabei war, bleibt auf „–“ und bekommt 0 Punkte. Beim Speichern wird die Platzierungsgebühr automatisch als Strafe eingetragen (1. Platz 0 €, 2. Platz {money(placeFee(2))}, 3. Platz {money(placeFee(3))} …).</div>
      )}
      {dbl && <TeamsCard ev={ev} />}
      {dbl && <div className="section-title">Team-Platzierungen</div>}
      {dbl && (
        <div className="list">
          {teams.map((t, i) => {
            const pl = places[t[0]];
            return (
              <div className="item" key={i}>
                <b style={{ width: 28 }}>{i + 1}</b>
                <div className="grow">
                  <div className="title">{t.map((id) => playerName(data, id)).join(' & ')}</div>
                  {pl ? <div className="sub">je {pointsFor(pl, true)} Pkt. · je {money(placeFee(pl))}</div> : null}
                </div>
                <select className="place-select" disabled={disabled} value={pl ?? ''} onChange={(e) => {
                  const v = e.target.value;
                  setPlaces((p) => { const c = { ...p }; t.forEach((id) => { if (v) c[id] = Number(v); else delete c[id]; }); return c; });
                }}>
                  <option value="">–</option>
                  {Array.from({ length: teams.length }, (_, k) => k + 1).map((k) => <option key={k} value={k}>{k}.</option>)}
                </select>
              </div>
            );
          })}
          {teams.length === 0 && <div className="item muted">Noch keine Teams (es braucht Zusagen).</div>}
        </div>
      )}
      {!dbl && <Guests ev={ev} />}
      {!dbl && <div className="list">
        {sorted.map((m) => (
          <div className="item" key={m.id}>
            <Avatar name={m.name} id={m.id} />
            <div className="grow"><div className="title" style={{ opacity: !isGuestKey(m.id) && absent(m.id) && !places[m.id] ? 0.5 : 1 }}>{m.name}</div>{places[m.id] ? <div className="sub">{isGuestKey(m.id) ? 'Gast · keine Wertung, keine Gebühr' : `${pointsFor(scored(places[m.id]))} Pkt. · ${money(placeFee(scored(places[m.id])))}${scored(places[m.id]) !== places[m.id] ? ` · zählt als ${scored(places[m.id])}.` : ''}`}</div> : null}</div>
            <select
              className="place-select"
              disabled={disabled}
              value={places[m.id] ?? ''}
              onChange={(e) => {
                const v = e.target.value;
                setPlaces((p) => {
                  const c = { ...p };
                  if (v) c[m.id] = Number(v);
                  else delete c[m.id];
                  return c;
                });
              }}
            >
              <option value="">–</option>
              {Array.from({ length: n }, (_, i) => i + 1).map((i) => <option key={i} value={i}>{dbl ? `Team ${i}.` : `${i}.`}</option>)}
            </select>
          </div>
        ))}
      </div>}
      {!dbl && dupes.length > 0 && <p className="error">Platz {dupes.join(', ')} ist doppelt vergeben (bei K.O. z. B. zwei 3. Plätze ist das okay).</p>}
      {dbl && dupes.length > 0 && <p className="error">Platz {dupes.join(', ')} hat mehr als 2 Spieler.</p>}
      {!disabled && (
        <button className="btn primary block" disabled={!dirty} onClick={() => run(() => api.savePlacements(
          eventId,
          Object.entries(places).filter(([k]) => !isGuestKey(k)).map(([member_id, place]) => ({ member_id, place, fee_place: dbl ? place : scored(place) })),
          dbl ? undefined : Object.fromEntries(Object.entries(places).filter(([k]) => isGuestKey(k)).map(([k, pl]) => [k.slice(5), pl])),
        ))}>
          {dirty ? 'Platzierungen speichern' : 'Gespeichert'}
        </button>
      )}
    </>
  );
}

function Summary({ eventId }: { eventId: string }) {
  const { data } = useApp();
  const closed = data.events.find((e) => e.id === eventId)?.status === 'geschlossen';
  const preview = absenceFines(data, eventId);
  const fines = data.fines.filter((f) => f.event_id === eventId);
  const place = (mid: string) => data.placements.find((p) => p.event_id === eventId && p.member_id === mid)?.place;
  const rows = data.members
    .map((m) => {
      const fs = fines.filter((f) => f.member_id === m.id);
      const straf = sum(fs.filter((f) => f.kind !== 'platz' && f.kind !== 'abwesend'));
      const platz = sum(fs.filter((f) => f.kind === 'platz'));
      const abw = sum(fs.filter((f) => f.kind === 'abwesend'));
      return { m, straf, platz, abw, total: straf + platz + abw, place: place(m.id) };
    })
    .filter((r) => r.total > 0 || r.place)
    .sort((a, b) => b.total - a.total);
  return (
    <>
      <div className="list">
        <div className="item row-between" style={{ fontWeight: 700 }}>
          <span>Summe des Abends</span>
          <span className="amount">{money(sum(fines))}</span>
        </div>
        {rows.map((r) => (
          <div className="item" key={r.m.id}>
            <Avatar name={r.m.name} id={r.m.id} />
            <div className="grow">
              <div className="title">{r.m.name}{r.place ? ` · ${r.place}. Platz` : ''}</div>
              <div className="sub">{r.abw ? `Nicht dabei: Ø der Anwesenden` : `Strafen ${money(r.straf)} + Platzierung ${money(r.platz)}`}</div>
            </div>
            <span className="amount">{money(r.total)}</span>
          </div>
        ))}
        {rows.length === 0 && <div className="item muted">Noch nichts eingetragen.</div>}
      </div>
      {!closed && preview.list.length > 0 && (
        <div className="card">
          <b>Nicht dabei ({preview.absent.length})</b>
          <div className="muted small" style={{ margin: '4px 0 6px' }}>Zahlen beim Abschließen je {money(preview.avg)}: der Durchschnitt der Strafen aller {preview.presentCount} Anwesenden. Passive zahlen nichts.</div>
          <div>{preview.absent.map((m) => m.name).join(', ')}</div>
        </div>
      )}
      <p className="muted small">Nach „Abend abschließen“ sieht jedes Mitglied seinen Betrag und kann ihn per PayPal bezahlen.</p>
    </>
  );
}

/** Strafen wie 180 / High Finish: zahlen alle Anwesenden außer dem Werfer */
function ForAllSheet({ item, eventId, onClose }: { item: CatalogItem; eventId: string; onClose: () => void }) {
  const { data, api, run } = useApp();
  const present = data.attendance.filter((a) => a.event_id === eventId && a.status === 'dabei').map((a) => a.member_id);
  const placed = data.placements.filter((p) => p.event_id === eventId).map((p) => p.member_id);
  const initial = present.length ? present : placed.length ? placed : participants(data, eventId).map((m) => m.id);
  const [who, setWho] = useState<Set<string>>(new Set(initial));
  const [thrower, setThrower] = useState('');
  const isHf = /high\s*-?\s*finish/i.test(item.name);
  const is180 = /180/.test(item.name);
  const [score, setScore] = useState('');
  const scoreNum = Number(score);
  const scoreOk = !isHf || (Number.isInteger(scoreNum) && scoreNum >= 100 && scoreNum <= 170);
  const payers = participants(data, eventId).filter((m) => who.has(m.id) && m.id !== thrower);
  const throwerName = data.members.find((m) => m.id === thrower)?.name;
  const toggle = (id: string) => setWho((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const save = () =>
    run(async () => {
      const label = isHf ? `${item.name} ${scoreNum}` : item.name;
      const it = { ...item, name: throwerName ? `${label} (${throwerName})` : label };
      for (const m of payers) await api.addFine(eventId, m.id, it);
      if (thrower && (isHf || is180)) await api.addThrow(eventId, thrower, isHf ? 'hf' : '180', isHf ? scoreNum : null);
    }).then(onClose);
  return (
    <Sheet title={`${item.name} · ${money(item.amount)} pro Person`} onClose={onClose}>
      <label className="field"><span>Wer hat geworfen?</span>
        <select className="input" value={thrower} onChange={(e) => setThrower(e.target.value)}>
          <option value="">– bitte wählen –</option>
          {participants(data, eventId).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select></label>
      {isHf && (
        <label className="field"><span>Wie hoch war das Finish? (100–170)</span>
          <input className="input" type="number" inputMode="numeric" min={100} max={170} placeholder="z. B. 121" value={score} onChange={(e) => setScore(e.target.value)} />
        </label>
      )}
      <div className="muted small" style={{ marginBottom: 8 }}>Anwesend. Alle außer dem Werfer zahlen:</div>
      <div className="chips" style={{ flexWrap: 'wrap' }}>
        {participants(data, eventId).map((m) => (
          <button key={m.id} className={'chip ' + (who.has(m.id) && m.id !== thrower ? 'on' : '')} style={{ padding: '7px 12px', textDecoration: m.id === thrower ? 'line-through' : 'none' }} disabled={m.id === thrower} onClick={() => toggle(m.id)}>{m.name}</button>
        ))}
      </div>
      <button className="btn primary block" disabled={!thrower || !payers.length || !score && isHf || !scoreOk} onClick={save}>
        Bei {payers.length} Personen eintragen ({money(payers.length * item.amount)})
      </button>
    </Sheet>
  );
}

/** Einzel- oder Doppel-WM festlegen (Vorgabe: jede 3. ist Doppel) */
export function WmType({ eventId, disabled }: { eventId: string; disabled?: boolean }) {
  const { data, api, run } = useApp();
  const ev = data.events.find((e) => e.id === eventId)!;
  const dbl = isDouble(data, ev);
  return (
    <div style={{ marginBottom: 16 }}>
      <div className="seg" style={{ marginBottom: 4 }}>
        <button className={!dbl ? 'on' : ''} disabled={disabled} onClick={() => run(() => api.setEventDouble(eventId, false))}>Einzel-WM</button>
        <button className={dbl ? 'on' : ''} disabled={disabled} onClick={() => run(() => api.setEventDouble(eventId, true))}>Doppel-WM</button>
      </div>
      <div className="muted small" style={{ paddingLeft: 4 }}>{ev.is_double == null ? 'Automatisch: jede 3. Dart-WM ist eine Doppel-WM.' : 'Von Hand festgelegt.'}</div>
    </div>
  );
}
