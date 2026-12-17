import { notify } from './components/dialog';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Backend, Member, Snapshot } from './types';
import { getBackend } from './data/backend';

type Ctx = {
  api: Backend;
  data: Snapshot;
  me: Member;
  reload: () => Promise<void>;
  run: (fn: () => Promise<unknown>) => Promise<void>;
};
const AppCtx = createContext<Ctx | null>(null);
export const useApp = () => useContext(AppCtx)!;

export function useBoot() {
  const [api, setApi] = useState<Backend | null>(null);
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    getBackend().then(async (b) => {
      setApi(b);
      setUserId(await b.currentUserId());
    });
  }, []);
  return { api, userId, setUserId };
}

export function AppProvider({ api, userId, children, onSignedOut }: { api: Backend; userId: string; children: ReactNode; onSignedOut: () => void }) {
  const [data, setData] = useState<Snapshot | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try {
      const s = await api.load();
      setData({ ...s, accounts: s.members, members: s.members.filter((m) => !m.is_hidden) });
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [api]);
  useEffect(() => {
    reload();
    const onFocus = () => document.visibilityState === 'visible' && reload();
    document.addEventListener('visibilitychange', onFocus);
    const t = setInterval(reload, 30000);
    return () => {
      document.removeEventListener('visibilitychange', onFocus);
      clearInterval(t);
    };
  }, [reload]);
  const run = useCallback(
    async (fn: () => Promise<unknown>) => {
      try {
        await fn();
      } catch (e) {
        notify((e as Error).message);
      }
      await reload();
    },
    [reload],
  );

  if (err && !data) return <div className="login center"><p className="error">Fehler beim Laden: {err}</p><button className="btn" onClick={reload}>Erneut versuchen</button></div>;
  if (!data) return <div className="login center muted">Lädt …</div>;
  const me = (data.accounts ?? data.members).find((m) => m.id === userId);
  if (!me)
    return (
      <div className="login center">
        <p className="muted">Profil nicht gefunden.</p>
        <button className="btn" onClick={() => api.signOut().then(onSignedOut)}>Abmelden</button>
      </div>
    );
  return <AppCtx.Provider value={{ api, data, me, reload, run }}>{children}</AppCtx.Provider>;
}
