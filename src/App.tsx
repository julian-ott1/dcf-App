import { useEffect, useState } from 'react';
import { AppProvider, useApp, useBoot } from './state';
import type { Nav, Route, Tab } from './nav';
import { Login } from './pages/Login';
import { StartPage } from './pages/Start';
import { EventDetail, TerminePage } from './pages/Termine';
import { MemberFines, StrafenPage } from './pages/Strafen';
import { HistWmDetail, SpielerDetail, StatistikPage, WmDetail } from './pages/Statistik';
import { Einstellungen, Install, Kasse, MehrPage, Mitglieder, Profil } from './pages/Mehr';
import { AbendPage } from './pages/Abend';
import { DialogHost } from './components/dialog';
import { IHome, IChart, IDartArrow, IList, IMore } from './components/Icons';

export default function App() {
  const { api, userId, setUserId } = useBoot();
  if (!api || userId === undefined) return <div className="login center muted">Lädt …</div>;
  if (!userId) return <Login api={api} onDone={setUserId} />;
  return (
    <AppProvider api={api} userId={userId} onSignedOut={() => setUserId(null)}>
      <Shell onSignOut={() => setUserId(null)} />
    </AppProvider>
  );
}

function Shell({ onSignOut }: { onSignOut: () => void }) {
  const { api } = useApp();
  const [route, setRoute] = useState<Route>({ tab: 'start' });
  const nav: Nav = (r) => setRoute(r);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);

  const page = (() => {
    const { tab, view, id } = route;
    if (view === 'abend' && id) return <AbendPage id={id} nav={nav} />;
    if (view === 'event' && id) return <EventDetail id={id} nav={nav} />;
    if (view === 'member' && id) return <MemberFines id={id} nav={nav} />;
    if (view === 'wm' && id) return <WmDetail id={id} nav={nav} />;
    if (view === 'hwm' && id) return <HistWmDetail id={id} nav={nav} />;
    if (view === 'spieler' && id) return <SpielerDetail id={id} nav={nav} />;
    if (view === 'mitglieder') return <Mitglieder nav={nav} />;
    if (view === 'kasse') return <Kasse nav={nav} />;
    if (view === 'einstellungen') return <Einstellungen nav={nav} />;
    if (view === 'profil') return <Profil nav={nav} onSignOut={onSignOut} />;
    if (view === 'install') return <Install nav={nav} />;
    if (tab === 'termine') return <TerminePage nav={nav} />;
    if (tab === 'strafen') return <StrafenPage nav={nav} />;
    if (tab === 'statistik') return <StatistikPage nav={nav} />;
    if (tab === 'mehr') return <MehrPage nav={nav} onSignOut={onSignOut} />;
    return <StartPage nav={nav} />;
  })();

  const T = ({ t, label, icon }: { t: Tab; label: string; icon: React.ReactNode }) => (
    <button className={'tab ' + (route.tab === t ? 'on' : '')} onClick={() => nav({ tab: t })}>{icon}<span>{label}</span></button>
  );

  return (
    <div className="app">
      {api.mode === 'demo' && <div className="banner">Demo-Modus · Daten nur auf diesem Gerät</div>}
      {page}
      <DialogHost />
      <nav className="tabbar">
        <div className="tabbar-inner">
          <T t="termine" label="Home" icon={<IHome />} />
          <T t="strafen" label="Strafen" icon={<IList />} />
          <button className={'tab tab-center ' + (route.tab === 'start' ? 'on' : '')} onClick={() => nav({ tab: 'start' })}>
            <span className="fab"><IDartArrow size={38} /></span>
            <span className="lbl">Start</span>
          </button>
          <T t="statistik" label="Statistik" icon={<IChart />} />
          <T t="mehr" label="Mehr" icon={<IMore />} />
        </div>
      </nav>
    </div>
  );
}
