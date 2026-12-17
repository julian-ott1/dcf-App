import { ask } from '../components/dialog';
import { useState } from 'react';
import { useApp } from '../state';
import type { Nav } from '../nav';
import { Avatar, Back, Header } from '../components/ui';
import { IBook, ILink, IUser, IUsers, IWallet } from '../components/Icons';
import { withTitle, fmtShort, money, sortEvents, sum } from '../util';
import { resetDemo } from '../data/demo';

export function MehrPage({ nav, onSignOut }: { nav: Nav; onSignOut: () => void }) {
  const { data, me, api } = useApp();
  const kasse = sum(data.fines.filter((f) => f.paid));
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
        <Row icon={<IUser size={22} />} title="Mein Profil" sub="Name, Passwort, Abmelden" view="profil" />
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
            <Avatar name={m.name} />
            <div className="grow">
              <div className="title">{withTitle(m)}</div>
              <div className="sub">{m.is_treasurer ? 'Kasse · ' : ''}{m.is_super ? 'Super-Admin' : m.is_admin ? 'Admin' : 'Mitglied'}{m.is_passive ? ' · passiv' : ''}</div>
              {me.is_super && m.id !== me.id && (
                <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                  <button className="btn sm" onClick={async () => (await ask(`${m.name} ${m.is_admin ? 'die Admin-Rechte entziehen' : 'zum Admin machen'}?\n\nAdmins dürfen am Abend Strafen vergeben.`)) && run(async () => { if (m.is_super) await api.setSuper(m.id, false); await api.setAdmin(m.id, !m.is_admin); })}>
                    {m.is_admin ? 'Admin entfernen' : 'Zum Admin'}
                  </button>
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
                <Avatar name={a.name} />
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
  const { data, me } = useApp();
  const paid = data.fines.filter((f) => f.paid);
  const closedIds = new Set(data.events.filter((e) => e.status === 'geschlossen').map((e) => e.id));
  const open = data.fines.filter((f) => !f.paid && (me.is_admin || closedIds.has(f.event_id)));
  const evs = sortEvents(data.events).filter((e) => paid.some((f) => f.event_id === e.id)).reverse();
  return (
    <>
      <Back onClick={() => nav({ tab: 'mehr' })} label="Mehr" />
      <div className="card hero">
        <span className="eyebrow">Kassenstand</span>
        <div className="big-date">{money(sum(paid))}</div>
        <div className="muted">Noch offen: {money(sum(open))}</div>
      </div>
      <div className="section-title">Eingänge nach Abend</div>
      <div className="list">
        {evs.map((e) => <div className="item" key={e.id}><div className="grow title">{fmtShort(e.date)}</div><span className="ok-text">{money(sum(paid.filter((f) => f.event_id === e.id)))}</span></div>)}
        {evs.length === 0 && <div className="item muted">Noch keine bezahlten Strafen.</div>}
      </div>
    </>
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
            <div className="grow"><div className="title">{r.name}</div><div className="sub">{r.is_super ? 'wird Super-Admin' : r.is_admin ? 'wird Admin' : 'Mitglied'}{r.is_passive ? ' · passiv' : ''}</div></div>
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
