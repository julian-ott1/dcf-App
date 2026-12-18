import { ask } from '../components/dialog';
import { useState } from 'react';
import { useApp } from '../state';
import type { Nav } from '../nav';
import type { CatalogItem } from '../types';
import { Avatar, Back, Header, Seg, Sheet } from '../components/ui';
import { withTitle, eventLabel, CATEGORIES, dayNum, fmtLong, fmtShort, monthShort, money, paypalLink, sortEvents, sum, visibleFines, groupCatalog } from '../util';

type View = 'uebersicht' | 'buch' | 'katalog';

export function StrafenPage({ nav }: { nav: Nav }) {
  const [v, setV] = useState<View>('uebersicht');
  return (
    <>
      <Header title="Strafen" onAvatar={() => nav({ tab: 'mehr', view: 'profil' })} />
      <Seg value={v} onChange={setV} options={[['uebersicht', 'Übersicht'], ['buch', 'Strafenbuch'], ['katalog', 'Katalog']]} />
      {v === 'uebersicht' && <Overview nav={nav} />}
      {v === 'buch' && <Book nav={nav} />}
      {v === 'katalog' && <Catalog />}
    </>
  );
}

function Overview({ nav }: { nav: Nav }) {
  const { data, me } = useApp();
  const fines = visibleFines(data, me.is_admin).filter((f) => !f.paid);
  const rows = data.members
    .map((m) => {
      const fs = fines.filter((f) => f.member_id === m.id);
      return { m, total: sum(fs), evenings: new Set(fs.map((f) => f.event_id)).size };
    })
    .sort((a, b) => b.total - a.total || a.m.name.localeCompare(b.m.name));
  const debtors = rows.filter((r) => r.total > 0);
  return (
    <div className="list">
      <div className="item muted" style={{ fontWeight: 600 }}>
        <span>Offen: <span className="amount" style={{ fontSize: 17 }}>{money(sum(fines))}</span> bei {debtors.length} Mitgliedern</span>
      </div>
      {rows.map(({ m, total, evenings }) => (
        <button className="item" key={m.id} onClick={() => nav({ tab: 'strafen', view: 'member', id: m.id })}>
          <Avatar name={m.name} id={m.id} />
          <div className="grow">
            <div className={'title ' + (m.id === me.id ? 'me' : '')}>{withTitle(m)}{m.id === me.id ? ' · du' : ''}</div>
            <div className="sub">{evenings ? `${evenings} Abend${evenings > 1 ? 'e' : ''} offen` : 'alles bezahlt'}</div>
          </div>
          <span className={'amount ' + (total ? '' : 'ok')}>{money(total)}</span>
          <span className="chev">›</span>
        </button>
      ))}
    </div>
  );
}

function Book({ nav }: { nav: Nav }) {
  const { data, me } = useApp();
  const fines = visibleFines(data, me.is_admin);
  const evs = sortEvents(data.events).filter((e) => fines.some((f) => f.event_id === e.id)).reverse();
  if (!evs.length) return <div className="card muted">Noch keine Strafen eingetragen.</div>;
  return (
    <div className="list">
      {evs.map((e) => {
        const fs = fines.filter((f) => f.event_id === e.id);
        return (
          <button className="item" key={e.id} onClick={() => nav({ tab: 'termine', view: 'event', id: e.id })}>
            <div className="date-badge"><b>{dayNum(e.date)}</b><span>{monthShort(e.date)}</span></div>
            <div className="grow"><div className="title">{eventLabel(data, e)}</div><div className="sub">{fs.length} Strafen{e.status !== 'geschlossen' ? ' · noch nicht abgeschlossen' : ''}</div></div>
            <span className="amount">{money(sum(fs))}</span>
            <span className="chev">›</span>
          </button>
        );
      })}
    </div>
  );
}

function Catalog() {
  const { data, me } = useApp();
  const [edit, setEdit] = useState<Partial<CatalogItem> | null>(null);
  return (
    <>
      {groupCatalog(data.catalog).map(([cat, items]) => (
        <div key={cat}>
          <div style={{ margin: '18px 4px 8px', fontWeight: 700 }}>{cat}{items.some((c) => c.for_all) && <span className="muted small"> · zahlen alle Anwesenden</span>}</div>
          <div className="list">
            {items.map((c) => (
              <button className="item" key={c.id} disabled={!me.is_super} onClick={() => setEdit(c)} style={{ opacity: c.active ? 1 : 0.45 }}>
                <div className="grow title">{c.name}{!c.active && ' (inaktiv)'}</div>
                <span className="amount" style={{ fontSize: 17 }}>{money(c.amount)}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
      {data.catalog.length === 0 && <div className="card muted">Katalog ist leer.</div>}
      {me.is_super && <button className="btn ghost block" onClick={() => setEdit({ name: '', amount: 1.5, active: true, category: CATEGORIES[0] })}>+ Strafe hinzufügen</button>}
      {edit && <CatalogForm item={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function CatalogForm({ item, onClose }: { item: Partial<CatalogItem>; onClose: () => void }) {
  const { api, run } = useApp();
  const [name, setName] = useState(item.name ?? '');
  const [amount, setAmount] = useState(String(item.amount ?? '').replace('.', ','));
  const [active, setActive] = useState(item.active ?? true);
  const [category, setCategory] = useState(item.category ?? CATEGORIES[0]);
  const [forAll, setForAll] = useState(item.for_all ?? false);
  const value = Number(amount.replace(',', '.'));
  return (
    <Sheet title={item.id ? 'Strafe bearbeiten' : 'Neue Strafe'} onClose={onClose}>
      <label className="field"><span>Bezeichnung</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="field"><span>Betrag in €</span><input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
      <label className="field"><span>Abschnitt</span>
        <select className="input" value={category} onChange={(e) => { setCategory(e.target.value); setForAll(e.target.value === CATEGORIES[1]); }}>
          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select></label>
      <label className="field" style={{ display: 'flex', gap: 10, alignItems: 'center' }}><input type="checkbox" checked={forAll} onChange={(e) => setForAll(e.target.checked)} /> zahlen alle Anwesenden (z. B. 180)</label>
      <label className="field" style={{ display: 'flex', gap: 10, alignItems: 'center' }}><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> aktiv (beim Vergeben anzeigen)</label>
      <button className="btn primary block" disabled={!name.trim() || !(value >= 0)} onClick={() => run(() => api.saveCatalogItem({ id: item.id, name: name.trim(), amount: value, active, category, for_all: forAll })).then(onClose)}>Speichern</button>
      {item.id && <button className="btn danger block" style={{ marginTop: 10 }} onClick={async () => (await ask('Strafe aus dem Katalog löschen? Bereits vergebene Strafen bleiben erhalten.')) && run(() => api.deleteCatalogItem(item.id!)).then(onClose)}>Löschen</button>}
    </Sheet>
  );
}

export function MemberFines({ id, nav }: { id: string; nav: Nav }) {
  const { data, me, api, run } = useApp();
  const m = data.members.find((x) => x.id === id);
  if (!m) return <Back onClick={() => nav({ tab: 'strafen' })} />;
  const fines = visibleFines(data, me.is_admin).filter((f) => f.member_id === id);
  const open = fines.filter((f) => !f.paid);
  const openSum = sum(open);
  const pay = paypalLink(data.settings.paypal_me, openSum);
  const evs = sortEvents(data.events).filter((e) => fines.some((f) => f.event_id === e.id)).reverse();

  return (
    <>
      <Back onClick={() => nav({ tab: 'strafen' })} label="Strafen" />
      <div className="card hero">
        <span className="eyebrow">{m.id === me.id ? 'Deine Strafen' : `Strafen von ${m.name}`}</span>
        <div className="big-date" style={{ color: openSum ? 'var(--red)' : 'var(--green)' }}>{openSum ? `${money(openSum)} offen` : 'Alles bezahlt'}</div>
        {openSum > 0 && m.id === me.id && (pay ? (
          <a className="btn primary block" href={pay} target="_blank" rel="noreferrer" style={{ textDecoration: 'none', marginTop: 12 }}>Jetzt mit PayPal bezahlen</a>
        ) : <div className="muted small">PayPal-Link ist noch nicht hinterlegt (Admin: Mehr › Einstellungen).</div>)}
        {openSum > 0 && me.is_treasurer && (
          <button className="btn block" style={{ marginTop: 10 }} onClick={async () => (await ask(`${money(openSum)} von ${m.name} als bezahlt markieren?`)) && run(() => api.setFinesPaid(open.map((f) => f.id), true))}>Alles als bezahlt markieren</button>
        )}
      </div>
      {evs.map((e) => {
        const fs = fines.filter((f) => f.event_id === e.id);
        const allPaid = fs.every((f) => f.paid);
        return (
          <div key={e.id}>
            <div className="row-between" style={{ margin: '18px 4px 8px' }}>
              <b>{fmtLong(e.date)}</b>
              <span className={allPaid ? 'ok-text' : 'amount'} style={{ fontSize: 16 }}>{allPaid ? 'bezahlt' : money(sum(fs.filter((f) => !f.paid)))}</span>
            </div>
            <div className="list">
              {fs.map((f) => (
                <div className="item" key={f.id}>
                  <div className="grow"><div className="title">{f.name}</div><div className="sub">{fmtShort(e.date)}{f.paid ? ' · bezahlt' : ''}</div></div>
                  <span className={'amount ' + (f.paid ? 'ok' : '')} style={{ fontSize: 16 }}>{money(f.amount)}</span>
                  {me.is_treasurer && <button className="btn sm" onClick={() => run(() => api.setFinesPaid([f.id], !f.paid))}>{f.paid ? 'offen' : 'bezahlt'}</button>}
                  {(me.is_super || me.can_delete_fines) && <button className="btn danger sm" aria-label="Strafe löschen" onClick={async () => (await ask(`Strafe „${f.name}“ (${money(f.amount)}) von ${m.name} löschen?`, 'Löschen')) && run(() => api.deleteFine(f.id))}>✕</button>}
                </div>
              ))}
            </div>
          </div>
        );
      })}
      {evs.length === 0 && <div className="card muted">Keine Strafen.</div>}
    </>
  );
}
