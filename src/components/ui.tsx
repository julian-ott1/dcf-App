import type { ReactNode } from 'react';
import { initials } from '../util';
import { useApp } from '../state';

export function Header({ title, onAvatar }: { title: string; onAvatar?: () => void }) {
  const { me } = useApp();
  return (
    <div className="header">
      <img className="logo" src={import.meta.env.BASE_URL + "logo-160.png"} alt="DCF" />
      <h1>{title}</h1>
      <button className="avatar" onClick={onAvatar} aria-label="Profil" style={me.avatar_url ? { padding: 0, overflow: 'hidden' } : undefined}>
        {me.avatar_url ? <img src={me.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : initials(me.name)}
      </button>
    </div>
  );
}

export const Back = ({ onClick, label = 'Zurück' }: { onClick: () => void; label?: string }) => (
  <button className="back" onClick={onClick}>‹ {label}</button>
);

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="seg">
      {options.map(([v, l]) => (
        <button key={v} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>
      ))}
    </div>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="row-between"><h3>{title}</h3><button className="muted" onClick={onClose}>Schließen</button></div>
        {children}
      </div>
    </div>
  );
}

export function Avatar({ name, id, size }: { name: string; id?: string; size?: number }) {
  const { data } = useApp();
  const url = id ? (data.accounts ?? data.members).find((m) => m.id === id)?.avatar_url : null;
  const st = size ? { width: size, height: size, fontSize: size * 0.38 } : undefined;
  if (url) return <img className="avatar sm" src={url} alt={name} style={{ ...st, objectFit: 'cover', padding: 0 }} />;
  return <div className="avatar sm" style={st}>{initials(name)}</div>;
}
