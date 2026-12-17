import type { ReactNode } from 'react';
import { initials } from '../util';
import { useApp } from '../state';

export function Header({ title, onAvatar }: { title: string; onAvatar?: () => void }) {
  const { me } = useApp();
  return (
    <div className="header">
      <img className="logo" src={import.meta.env.BASE_URL + "logo-160.png"} alt="DCF" />
      <h1>{title}</h1>
      <button className="avatar" onClick={onAvatar} aria-label="Profil">{initials(me.name)}</button>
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

export const Avatar = ({ name }: { name: string }) => <div className="avatar sm">{initials(name)}</div>;
