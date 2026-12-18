import { ask } from '../components/dialog';
import { useState } from 'react';
import { useApp } from '../state';
import type { Nav } from '../nav';
import { Avatar, Back, Header, Sheet } from '../components/ui';
import type { CashEntry } from '../types';
import { IBook, ILink, IUser, IUsers, IWallet } from '../components/Icons';
import { cashBalance, fmtBirthday, validBirthday, eventLabel, todayISO, withTitle, fmtShort, money, sortEvents, sum } from '../util';
import { resetDemo } from '../data/demo';

export function MehrPage({ nav, onSignOut }: { nav: Nav; onSignOut: () => void }) {
  const { data, me, api } = useApp();
  const kasse = cashBalance(data);
  const Row = ({ icon, title, sub, right, view }: { icon: React.ReactNode; title: string; sub?: string; right?: string; view: string }) => (
    <button className="item" onClick={() => nav({ tab: 'mehr', view })}>
      <div className="icon-box">{icon}</div>
      <div className="grow"><div className="title">{title}</div>{sub && <div className="sub">{sub}</div>}</div>
      {right && <span className="muted">{right}</span>}
      <span className="chev">›</span>
    </button>
  );
  return (
    <>
      <Header title="Mehr" onAvatar={() => nav({ tab: 'mehr', view: 'profil' })} />
      <div className="list">
        <Row icon={<IWallet size={22} />} title="Kasse" right={money(kasse)} view="kasse" />
        <Row icon={<IUsers size={22} />} title="Mitglieder" right={String(data.members.length)} view="mitglieder" />
      </div>
      {me.is_super && (
        <div className="list">
          <Row icon={<ILink size={22} />} title="Einladungslink & PayPal" sub="Nur für Admins" view="einstellungen" />
        </div>
      )}
      <div className="list">
        <Row icon={<IBook size={22} />} title="App installieren" sub="Zum Home-Bildschirm hinzufügen" view="install" />
        <Row icon={<IUser size={22} />} title="Mein Profil" sub="Foto, Name, Passwort, Abmelden" view="profil" />
      </div>
      {api.mode === 'demo' && (
        <div className="list">
          <button className="item" onClick={() => { resetDemo(); onSignOut(); }}><div className="grow title amount">Demo-Daten zurücksetzen</div></button>
        </div>
      )}
    </>
  );
}

export function Mitglieder({ nav }: { nav: Nav }) {
  const { data, me, api, run } = useApp();
  return (
    <>
      <Back onClick={() => nav({ tab: 'mehr' })} label="Mehr" />
      <div className="section-title">Mitglieder ({data.members.length}){data.members.some((m) => m.is_passive) && <span className="muted small"> · {data.members.filter((m) => m.is_passive).length} passiv</span>}</div>
      <div className="list">
        {data.members.map((m) => (
          <div className="item" key={m.id} style={{ alignItems: 'flex-start' }}>
            <Avatar name={m.name} id={m.id} />
            <div className="grow">
              <div className="title">{withTitle(m)}</div>
              <div className="sub">{m.is_treasurer ? 'Kasse · ' : ''}{m.is_super ? 'Super-Admin' : m.is_admin ? 'Admin' : 'Mitglied'}{m.is_passive ? ' · passiv' : ''}{m.can_delete_fines && !m.is_super ? ' · darf Strafen löschen' : ''}{m.birthday ? ` · 🎂 ${fmtBirthday(m.birthday)}` : ''}</div>
              {me.is_super && m.id !== me.id && (
                <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                  <button className="btn sm" onClick={async () => (await ask(`${m.name} ${m.is_admin ? 'die Admin-Rechte entziehen' : 'zum Admin machen'}?\n\nAdmins dürfen am Abend Strafen vergeben.`)) && run(async () => { if (m.is_super) await api.setSuper(m.id, false); await api.setAdmin(m.id, !m.is_admin); })}>
                    {m.is_admin ? 'Admin entfernen' : 'Zum Admin'}
                  </button>
                  <button className="btn sm" onClick={async () => (await ask(m.can_delete_fines ? `${m.name} das Recht zum Strafen-Löschen entziehen?` : `${m.name} erlauben, Strafen zu löschen?`)) && run(() => api.setCanDeleteFines(m.id, !m.can_delete_fines))}>
                    {m.can_delete_fines ? 'Löschrecht entfernen' : 'Darf Strafen löschen'}
                  </button>
                  <button className="btn sm" onClick={() => { const t = window.prompt(`Titel für ${m.name} (leer = kein Titel)`, m.title ?? ''); if (t !== null) run(() => api.setTitle(m.id, t.trim() || null)); }}>Titel</button>
                  <button className="btn sm" onClick={async () => (await ask(m.is_super ? `${m.name} die Super-Admin-Rechte entziehen?` : `${m.name} zum Super-Admin machen?\n\nSuper-Admins dürfen alles: Abende starten/abschließen, Platzierungen, Katalog, Mitglieder, Zahlungen.`)) && run(() => api.setSuper(m.id, !m.is_super))}>
                    {m.is_super ? 'Super entfernen' : 'Super-Admin'}
                  </button>
                  <button className="btn sm" onClick={async () => (await ask(m.is_passive ? `${m.name} wieder aktiv stellen?` : `${m.name} auf passiv stellen?\n\nPassive Mitglieder nehmen nur an Abenden teil, für die sie zugesagt haben (Strafen, Platzierung, Punkte). Sonst tauchen sie nicht auf.`)) && run(() => api.setPassive(m.id, !m.is_passive))}>
                    {m.is_passive ? 'Aktiv stellen' : 'Passiv stellen'}
                  </button>
                  <button className="btn sm" onClick={async () => (await ask(`${m.name} zum Geräte-Konto machen?\n\nDas Konto bekommt Admin-Rechte zum Eintragen, taucht aber nicht mehr als Mitglied auf (keine Rangliste, keine Platzierungen, keine Strafen).`, 'Ja, Gerät')) && run(async () => { await api.setAdmin(m.id, true); await api.setHidden(m.id, true); })}>
                    Als Gerät (Tablet)
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
      {me.is_super && data.roster && <Roster />}
      {me.is_super && (data.accounts ?? []).some((a) => a.is_hidden) && (
        <>
          <div className="section-title">Geräte-Konten</div>
          <p className="muted small">Dürfen Abende verwalten und Strafen eintragen, zählen aber nicht als Mitglied.</p>
          <div className="list">
            {(data.accounts ?? []).filter((a) => a.is_hidden).map((a) => (
              <div className="item" key={a.id}>
                <Avatar name={a.name} id={a.id} />
                <div className="grow"><div className="title">{a.name}</div><div className="sub">Geräte-Konto</div></div>
                {a.id !== me.id && <button className="btn sm" onClick={async () => (await ask(`${a.name} wieder zu einem normalen Mitglied machen?`)) && run(async () => { await api.setHidden(a.id, false); await api.setAdmin(a.id, false); })}>Zum Mitglied</button>}
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}

export function Kasse({ nav }: { nav: Nav }) {
  const { data, me, api, run } = useApp();
  const [edit, setEdit] = useState<Partial<CashEntry> | null>(null);
  const paid = data.fines.filter((f) => f.paid);
  const closedIds = new Set(data.events.filter((e) => e.status === 'geschlossen').map((e) => e.id));
  const open = data.fines.filter((f) => !f.paid && (me.is_admin || closedIds.has(f.event_id)));
  const evs = sortEvents(data.events).filter((e) => paid.some((f) => f.event_id === e.id));
  // Kassenbuch: manuelle Buchungen + bezahlte Strafen pro Abend, neueste zuerst
  const rows = [
    ...(data.cash ?? []).map((c) => ({ key: c.id, date: c.date, label: c.note, amount: Number(c.amount), entry: c })),
    ...evs.map((e) => ({ key: 'e' + e.id, date: e.date, label: `Strafen ${eventLabel(data, e)}`, amount: sum(paid.filter((f) => f.event_id === e.id)), entry: null })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <Back onClick={() => nav({ tab: 'mehr' })} label="Mehr" />
      <div className="card hero">
        <span className="eyebrow">Kassenstand</span>
        <div className="big-date">{money(cashBalance(data))}</div>
        <div className="muted">Noch offene Strafen: {money(sum(open))}</div>
      </div>
      {me.is_treasurer && (
        <div className="btn-row" style={{ marginTop: 0 }}>
          <button className="btn green" onClick={() => setEdit({ date: todayISO(), amount: undefined, note: '' })}>+ Einnahme</button>
          <button className="btn danger" onClick={() => setEdit({ date: todayISO(), amount: -0, note: '' })}>− Ausgabe</button>
        </div>
      )}
      <div className="section-title">Kassenbuch</div>
      <div className="list">
        {rows.map((r) => (
          <button className="item" key={r.key} disabled={!me.is_treasurer || !r.entry} onClick={() => r.entry && setEdit(r.entry)}>
            <div className="grow"><div className="title">{r.label}</div><div className="sub">{fmtShort(r.date)}</div></div>
            <span className={r.amount >= 0 ? 'ok-text' : 'amount'} style={{ fontSize: 17 }}>{r.amount >= 0 ? '+' : ''}{money(r.amount)}</span>
          </button>
        ))}
        {rows.length === 0 && <div className="item muted">Noch keine Buchungen.</div>}
      </div>
      {edit && <CashForm entry={edit} onClose={() => setEdit(null)} onSave={(e) => run(() => api.saveCash(e))} onDelete={(id) => run(() => api.deleteCash(id))} />}
    </>
  );
}

function CashForm({ entry, onClose, onSave, onDelete }: { entry: Partial<CashEntry>; onClose: () => void; onSave: (e: Omit<CashEntry, 'id'> & { id?: string }) => Promise<void>; onDelete: (id: string) => Promise<void> }) {
  const isOut = Object.is(entry.amount, -0) || (entry.amount ?? 0) < 0;
  const [out, setOut] = useState(isOut);
  const [amount, setAmount] = useState(entry.amount ? String(Math.abs(entry.amount)).replace('.', ',') : '');
  const [note, setNote] = useState(entry.note ?? '');
  const [date, setDate] = useState(entry.date ?? todayISO());
  const value = Number(amount.replace(',', '.'));
  return (
    <Sheet title={entry.id ? 'Buchung bearbeiten' : out ? 'Ausgabe eintragen' : 'Einnahme eintragen'} onClose={onClose}>
      <div className="seg">
        <button className={!out ? 'on' : ''} onClick={() => setOut(false)}>Einnahme (+)</button>
        <button className={out ? 'on' : ''} onClick={() => setOut(true)}>Ausgabe (−)</button>
      </div>
      <label className="field"><span>Betrag in €</span><input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" /></label>
      <label className="field"><span>Wofür?</span><input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={out ? 'z. B. Getränke, neue Pfeile' : 'z. B. Übertrag, Spende'} /></label>
      <label className="field"><span>Datum</span><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <button className="btn primary block" disabled={!(value > 0) || !note.trim()} onClick={() => onSave({ id: entry.id, date, note: note.trim(), amount: out ? -value : value }).then(onClose)}>Speichern</button>
      {entry.id && <button className="btn danger block" style={{ marginTop: 10 }} onClick={async () => (await ask('Buchung löschen?')) && onDelete(entry.id!).then(onClose)}>Löschen</button>}
    </Sheet>
  );
}

export function Einstellungen({ nav }: { nav: Nav }) {
  const { data, api, run } = useApp();
  const [paypal, setPaypal] = useState(data.settings.paypal_me);
  const link = `${location.origin}/?einladung=${encodeURIComponent(data.settings.invite_code)}`;
  const [copied, setCopied] = useState(false);
  return (
    <>
      <Back onClick={() => nav({ tab: 'mehr' })} label="Mehr" />
      <div className="section-title">Einladungslink</div>
      <div className="card">
        <p className="muted small" style={{ marginTop: 0 }}>Diesen Link an neue Mitglieder schicken. Sie registrieren sich damit mit Name und Passwort.</p>
        <div className="input" style={{ wordBreak: 'break-all', fontSize: 15 }}>{link}</div>
        <div className="btn-row">
          <button className="btn primary" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true))}>{copied ? 'Kopiert ✓' : 'Kopieren'}</button>
          <button className="btn" onClick={async () => (await ask('Neuen Link erzeugen? Der alte Link funktioniert dann nicht mehr.')) && run(() => api.saveSettings({ invite_code: Math.random().toString(36).slice(2, 10) }))}>Neuer Link</button>
        </div>
      </div>
      <div className="section-title">PayPal</div>
      <div className="card">
        <label className="field"><span>PayPal.me-Name der Vereinskasse (z. B. „DCFKasse“ aus paypal.me/DCFKasse)</span>
          <input className="input" value={paypal} onChange={(e) => setPaypal(e.target.value)} placeholder="DCFKasse" /></label>
        <button className="btn primary block" onClick={() => run(() => api.saveSettings({ paypal_me: paypal.trim() }))}>Speichern</button>
      </div>
    </>
  );
}

export function Profil({ nav, onSignOut }: { nav: Nav; onSignOut: () => void }) {
  const { me, api, run } = useApp();
  const [name, setName] = useState(me.name);
  const [pw, setPw] = useState('');
  return (
    <>
      <Back onClick={() => nav({ tab: 'mehr' })} label="Mehr" />
      <div className="section-title">Mein Profil</div>
      <PhotoCard />
      <BirthdayCard />
      <div className="card">
        <label className="field"><span>Anzeigename</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <button className="btn primary block" disabled={!name.trim() || name === me.name} onClick={() => run(() => api.renameMe(name.trim()))}>Name speichern</button>
        <p className="muted small">Zum Anmelden gilt weiterhin der Name, mit dem du dich registriert hast.</p>
      </div>
      {api.mode === 'live' && (
        <div className="card">
          <label className="field"><span>Neues Passwort</span><input className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
          <button className="btn block" disabled={pw.length < 6} onClick={() => run(() => api.changePassword(pw)).then(() => setPw(''))}>Passwort ändern</button>
        </div>
      )}
      <button className="btn danger block" onClick={() => api.signOut().then(onSignOut)}>Abmelden</button>
    </>
  );
}

export function Install({ nav }: { nav: Nav }) {
  return (
    <>
      <Back onClick={() => nav({ tab: 'mehr' })} label="Mehr" />
      <div className="section-title">App installieren</div>
      <div className="card">
        <b>iPhone (Safari)</b>
        <ol className="muted"><li>Seite in Safari öffnen</li><li>Teilen-Symbol (Quadrat mit Pfeil) tippen</li><li>„Zum Home-Bildschirm“ wählen</li></ol>
        <b>Android (Chrome)</b>
        <ol className="muted"><li>Menü ⋮ oben rechts</li><li>„App installieren“ bzw. „Zum Startbildschirm hinzufügen“</li></ol>
      </div>
    </>
  );
}

/** Namensliste: wer darf sich registrieren (und wird dabei automatisch Admin) */
function Roster() {
  const { data, api, run } = useApp();
  const [name, setName] = useState('');
  const registered = new Set((data.accounts ?? data.members).map((m) => m.name.toLowerCase()));
  const pending = (data.roster ?? []).filter((r) => !registered.has(r.name.toLowerCase()));
  return (
    <>
      <div className="section-title">Noch nicht registriert ({pending.length})</div>
      <p className="muted small">Nur Namen auf dieser Liste können sich mit dem Einladungslink registrieren, und zwar genau mit diesem Namen.</p>
      <div className="list">
        {pending.map((r) => (
          <div className="item" key={r.name}>
            <Avatar name={r.name} />
            <div className="grow"><div className="title">{withTitle(r)}</div><div className="sub">{r.is_super ? 'wird Super-Admin' : r.is_admin ? 'wird Admin' : 'Mitglied'}{r.is_passive ? ' · passiv' : ''}</div></div>
            <button className="btn sm" onClick={() => run(() => api.saveRosterEntry({ ...r, is_admin: !r.is_admin }))}>{r.is_admin ? 'kein Admin' : 'Admin'}</button>
            <button className="btn danger sm" onClick={async () => (await ask(`${r.name} von der Namensliste streichen?`)) && run(() => api.deleteRosterEntry(r.name))}>✕</button>
          </div>
        ))}
        {pending.length === 0 && <div className="item muted">Alle sind registriert.</div>}
      </div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <input className="input" placeholder="Neuer Name" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn primary" disabled={!name.trim()} onClick={() => run(() => api.saveRosterEntry({ name: name.trim(), is_admin: false })).then(() => setName(''))}>Hinzufügen</button>
      </div>
    </>
  );
}

/** Bild im Browser verkleinern (quadratisch, 400 px, JPEG) */
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file);
  const size = 400, side = Math.min(img.width, img.height);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  c.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
  return new Promise((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.85));
}

function BirthdayCard() {
  const { me, api, run } = useApp();
  const [d, setD] = useState(me.birthday ?? '');
  return (
    <div className="card">
      <label className="field"><span>Geburtstag</span><input className="input" type="date" value={d} min="1920-01-01" max={new Date().toISOString().slice(0, 10)} onChange={(e) => setD(e.target.value)} /></label>
      {!me.birthday && <p className="muted small" style={{ marginTop: 0 }}>Bitte eintragen, damit die anderen dir gratulieren können.</p>}
      <button className="btn primary block" disabled={!validBirthday(d) || d === me.birthday} onClick={() => run(() => api.setMyBirthday(d))}>Geburtstag speichern</button>
    </div>
  );
}

function PhotoCard() {
  const { me, api, run } = useApp();
  const [busy, setBusy] = useState(false);
  return (
    <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
      <Avatar name={me.name} id={me.id} size={72} />
      <div className="grow">
        <b>Profilfoto</b>
        <div className="muted small" style={{ margin: '2px 0 10px' }}>Für alle Mitglieder sichtbar.</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <label className="btn primary sm" style={{ cursor: 'pointer' }}>
            {busy ? 'Lädt …' : me.avatar_url ? 'Ändern' : 'Foto hochladen'}
            <input type="file" accept="image/*" hidden onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setBusy(true);
              await run(async () => api.setMyPhoto(await shrink(f)));
              setBusy(false);
            }} />
          </label>
          {me.avatar_url && <button className="btn sm" onClick={() => run(() => api.setMyPhoto(null))}>Entfernen</button>}
        </div>
      </div>
    </div>
  );
}
