export type Tab = 'termine' | 'strafen' | 'start' | 'statistik' | 'mehr';
export type Route = { tab: Tab; view?: string; id?: string };
export type Nav = (r: Route) => void;
