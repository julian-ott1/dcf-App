import { useEffect, useState } from 'react';

type Req = { msg: string; ok: string; resolve: (v: boolean) => void; alertOnly?: boolean };
let push: ((r: Req) => void) | null = null;

/** Eigener Bestätigungs-Dialog (statt window.confirm, sieht auf dem Handy besser aus). */
export const ask = (msg: string, ok = 'Bestätigen') => new Promise<boolean>((resolve) => (push ? push({ msg, ok, resolve }) : resolve(true)));
export const notify = (msg: string) => new Promise<boolean>((resolve) => (push ? push({ msg, ok: 'OK', resolve, alertOnly: true }) : resolve(true)));

export function DialogHost() {
  const [req, setReq] = useState<Req | null>(null);
  useEffect(() => {
    push = setReq;
    return () => {
      push = null;
    };
  }, []);
  if (!req) return null;
  const done = (v: boolean) => {
    req.resolve(v);
    setReq(null);
  };
  return (
    <div className="sheet-bg" style={{ alignItems: 'center', padding: 20 }} onClick={() => done(false)}>
      <div className="sheet" style={{ borderRadius: 22, paddingBottom: 18 }} onClick={(e) => e.stopPropagation()}>
        <p style={{ whiteSpace: 'pre-line', fontSize: 17, margin: '6px 0 18px' }}>{req.msg}</p>
        <div className={req.alertOnly ? '' : 'btn-row'} style={{ margin: 0 }}>
          {!req.alertOnly && <button className="btn" onClick={() => done(false)}>Abbrechen</button>}
          <button className="btn primary block" onClick={() => done(true)}>{req.ok}</button>
        </div>
      </div>
    </div>
  );
}
