type P = { size?: number };
const s = (size = 26) => ({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const });

export const ICalendar = ({ size }: P) => (<svg {...s(size)}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>);
export const IList = ({ size }: P) => (<svg {...s(size)}><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" /></svg>);
export const IChart = ({ size }: P) => (<svg {...s(size)}><path d="M3 21h18M6 21V10M11 21V4M16 21v-7M20 21v-4" /></svg>);
export const IMore = ({ size }: P) => (<svg {...s(size)}><circle cx="12" cy="12" r="9" /><circle cx="8" cy="12" r=".6" fill="currentColor" /><circle cx="12" cy="12" r=".6" fill="currentColor" /><circle cx="16" cy="12" r=".6" fill="currentColor" /></svg>);
export const IDart = ({ size }: P) => (<svg {...s(size)}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /></svg>);
export const ICheck = ({ size }: P) => (<svg {...s(size)}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>);
export const IX = ({ size }: P) => (<svg {...s(size)}><path d="M6 6l12 12M18 6L6 18" /></svg>);
export const IWallet = ({ size }: P) => (<svg {...s(size)}><rect x="3" y="6" width="18" height="14" rx="3" /><path d="M3 10h18M16 15h2" /></svg>);
export const IUsers = ({ size }: P) => (<svg {...s(size)}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.8a3.5 3.5 0 010 6.4M18 14.8c1.8.7 3 2.5 3.5 5.2" /></svg>);
export const IUser = ({ size }: P) => (<svg {...s(size)}><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4.2-6 8-6s7 2 8 6" /></svg>);
export const ILink = ({ size }: P) => (<svg {...s(size)}><path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1" /></svg>);
export const IBook = ({ size }: P) => (<svg {...s(size)}><path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3z" /><path d="M5 17a3 3 0 013-3h11" /></svg>);
export const ITrophy = ({ size }: P) => (<svg {...s(size)}><path d="M8 4h8v6a4 4 0 01-8 0zM8 6H4a3 3 0 003 4M16 6h4a3 3 0 01-3 4M12 14v4M8 21h8M10 18h4" /></svg>);
export const IHome = ({ size }: P) => (<svg {...s(size)}><path d="M3 11l9-7 9 7M5 10v10h14V10" /></svg>);
export const IDartArrow = ({ size }: P) => (
  <svg width={size ?? 26} height={size ?? 26} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2.5 21.5L7 17" strokeWidth={1.6} />
    <path d="M7 17l5.5-5.5" strokeWidth={3.6} />
    <path d="M8.6 17.2l-1.8-1.8M10.2 15.6l-1.8-1.8M11.8 14l-1.8-1.8" stroke="#1b5ea8" strokeWidth={1.1} />
    <path d="M12.5 11.5L16 8" strokeWidth={1.6} />
    <path d="M15.6 8.4L15 2.2l4.4 3.2z" fill="currentColor" strokeWidth={0.8} />
    <path d="M15.6 8.4l6.2.6-3.2-4.4z" fill="currentColor" strokeWidth={0.8} />
  </svg>
);
