import { useState } from 'react';
import type { Backend } from '../types';
import { demoBackend } from '../data/demo';
import { validBirthday } from '../util';

export function Login({ api, onDone }: { api: Backend; onDone: (id: string) => void }) {
  const invite = new URLSearchParams(location.search).get('einladung') ?? '';
  const [mode, setMode] = useState<'login' | 'register'>(invite ? 'register' : 'login');
  const [name, setName] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [bday, setBday] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const demo = api.mode === 'demo';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (mode === 'register' && !demo) {
      if (pw.length < 6) return setErr('Passwort muss mindestens 6 Zeichen haben.');
      if (pw !== pw2) return setErr('Passwörter stimmen nicht überein.');
    }
    if (mode === 'register' && !validBirthday(bday)) return setErr('Bitte deinen Geburtstag angeben.');
    setBusy(true);
    try {
      if (mode === 'login') await api.signIn(name, pw);
      else await api.signUp(name, pw, invite, bday);
      history.replaceState(null, '', '/');
      onDone((await api.currentUserId())!);
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="login" onSubmit={submit}>
      <img src={import.meta.env.BASE_URL + "icon-512.png"} alt="DCF" />
      <h1 className="center" style={{ margin: '0 0 4px' }}>Dartclub Frohnhausen</h1>
      <p className="center muted" style={{ marginTop: 0 }}>{mode === 'login' ? 'Anmelden' : 'Registrieren'}</p>
      {demo && <DemoPicker onPick={(n) => setName(n)} />}
      <label className="field"><span>Name</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="username" required /></label>
      {!demo && (
        <label className="field"><span>Passwort</span><input className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required /></label>
      )}
      {!demo && mode === 'register' && (
        <label className="field"><span>Passwort wiederholen</span><input className="input" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" required /></label>
      )}
      {mode === 'register' && (
        <label className="field"><span>Geburtstag</span><input className="input" type="date" value={bday} onChange={(e) => setBday(e.target.value)} min="1920-01-01" max={new Date().toISOString().slice(0, 10)} required /></label>
      )}
      {err && <p className="error">{err}</p>}
      <button className="btn primary block" disabled={busy}>{mode === 'login' ? 'Anmelden' : 'Konto erstellen'}</button>
      {(invite || demo) && (
        <button type="button" className="back center" style={{ marginTop: 16, alignSelf: 'center' }} onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
          {mode === 'login' ? 'Neu hier? Registrieren' : 'Schon registriert? Anmelden'}
        </button>
      )}
      {!invite && !demo && <p className="muted small center">Neu im Verein? Lass dir den Einladungslink von einem Admin schicken.</p>}
    </form>
  );
}

function DemoPicker({ onPick }: { onPick: (n: string) => void }) {
  const [names, setNames] = useState<{ name: string; is_admin: boolean }[]>([]);
  if (!names.length) demoBackend.load().then((s) => setNames(s.members));
  return (
    <div className="banner">
      <b>Demo-Modus</b> – Daten liegen nur auf diesem Gerät. Tippe einen Namen an (die ersten 5 sind Admins):
      <div className="chips" style={{ flexWrap: 'wrap', margin: '10px 0 0' }}>
        {names.map((m) => <button type="button" key={m.name} className={'chip ' + (m.is_admin ? 'on' : '')} style={{ padding: '6px 12px' }} onClick={() => onPick(m.name)}>{m.name}</button>)}
      </div>
    </div>
  );
}
