import { useState } from 'react';
import { useApp } from '../state';
import { Sheet } from './ui';
import { ask } from './dialog';
import { daysToBirthday, eventLabel, fmtBirthday, nextAge, sortEvents, voteCandidates, voteDeadline, voteOpen, voteWinners } from '../util';
import type { ClubEvent } from '../types';

const fmtDeadline = (d: Date) =>
  d.toLocaleString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + ' Uhr';
const fmtPostDate = (iso: string) => new Date(iso).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Schwarzes Brett: Spieler des Monats, Abstimmung, nächster Geburtstag, Notizen */
export function BoardCard() {
  const { data, me, api, run } = useApp();
  const [text, setText] = useState('');
  const [all, setAll] = useState(false);
  const [voting, setVoting] = useState<ClubEvent | null>(null);

  const closed = sortEvents(data.events).filter((e) => e.status === 'geschlossen').reverse();
  const openPolls = closed.filter((e) => voteOpen(e));
  const lastDone = closed.find((e) => !voteOpen(e) && voteWinners(data, e.id).max > 0);
  const winners = lastDone ? voteWinners(data, lastDone.id) : null;

  const bdays = data.members.filter((m) => m.birthday).map((m) => ({ m, days: daysToBirthday(m.birthday!), age: nextAge(m.birthday!) }));
  const minDays = Math.min(...bdays.map((b) => b.days));
  const nextB = bdays.filter((b) => b.days === minDays);

  const posts = data.posts ?? [];
  const shown = all ? posts : posts.slice(0, 5);
  const author = (id: string) => (data.accounts ?? data.members).find((m) => m.id === id)?.name ?? 'Ehemaliges Mitglied';

  return (
    <div className="card board">
      <div className="board-title">📌 Schwarzes Brett</div>

      {winners && lastDone && (
        <div className="board-row">
          <span className="board-icon">🏆</span>
          <div>
            <div className="muted small">Spieler des Monats · {eventLabel(data, lastDone)}</div>
            <b>{winners.members.map((m) => m.name).join(' & ')}</b> <span className="muted small">({winners.max} {winners.max === 1 ? 'Stimme' : 'Stimmen'})</span>
          </div>
        </div>
      )}

      {!me.is_hidden && openPolls.map((e) => {
        const mine = data.myVotes?.find((v) => v.event_id === e.id);
        const who = mine && data.members.find((m) => m.id === mine.member_id);
        return (
          <div className="board-row" key={e.id}>
            <span className="board-icon">🗳️</span>
            <div className="grow">
              <div><b>Wer war Spieler der {eventLabel(data, e)}?</b></div>
              <div className="muted small">Anonym · Abstimmung bis {fmtDeadline(voteDeadline(e))}</div>
              {who && <div className="small" style={{ marginTop: 4 }}>Deine Stimme: <b>{who.name}</b></div>}
              <button className="btn primary sm" style={{ marginTop: 8 }} onClick={() => setVoting(e)}>{who ? 'Stimme ändern' : 'Abstimmen'}</button>
            </div>
          </div>
        );
      })}

      {nextB.length > 0 && (
        <div className="board-row">
          <span className="board-icon">🎂</span>
          <div>
            {minDays === 0 ? (
              <>Heute hat {nextB.map((b) => `${b.m.name} (${b.age})`).join(' & ')} Geburtstag!</>
            ) : (
              <><span className="muted small">Nächster Geburtstag</span><br /><b>{nextB.map((b) => b.m.name).join(' & ')}</b> am {fmtBirthday(nextB[0].m.birthday!)} {minDays === 1 ? '(morgen)' : `(in ${minDays} Tagen)`} · wird {nextB[0].age}</>
            )}
          </div>
        </div>
      )}

      <div className="board-notes">
        {shown.map((p) => (
          <div className="board-note" key={p.id}>
            <div className="row-between">
              <span className="muted small"><b>{author(p.author_id)}</b> · {fmtPostDate(p.created_at)}</span>
              {(p.author_id === me.id || me.is_admin) && (
                <button className="muted small" aria-label="Notiz löschen" onClick={async () => (await ask('Diese Notiz löschen?')) && run(() => api.deletePost(p.id))}>✕</button>
              )}
            </div>
            <div style={{ whiteSpace: 'pre-wrap', marginTop: 2 }}>{p.text}</div>
          </div>
        ))}
        {posts.length > 5 && <button className="back" onClick={() => setAll(!all)}>{all ? 'Weniger anzeigen' : `Alle ${posts.length} Notizen anzeigen`}</button>}
      </div>

      {!me.is_hidden && (
        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
          <input className="input" placeholder="Notiz schreiben …" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
          <button className="btn primary" disabled={!text.trim()} onClick={() => run(() => api.addPost(text.trim())).then(() => setText(''))}>Posten</button>
        </div>
      )}

      {voting && <VoteSheet ev={voting} onClose={() => setVoting(null)} />}
    </div>
  );
}

function VoteSheet({ ev, onClose }: { ev: ClubEvent; onClose: () => void }) {
  const { data, me, api, run } = useApp();
  const mine = data.myVotes?.find((v) => v.event_id === ev.id)?.member_id;
  const list = voteCandidates(data, ev.id).filter((m) => m.id !== me.id);
  return (
    <Sheet title={`Spieler der ${eventLabel(data, ev)}`} onClose={onClose}>
      <p className="muted small">Deine Stimme ist anonym. Für dich selbst kannst du nicht stimmen. Bis zum Ende darfst du sie noch ändern.</p>
      <div className="list">
        {list.map((m) => (
          <button className={'item' + (m.id === mine ? ' selected' : '')} key={m.id} onClick={() => run(() => api.vote(ev.id, m.id)).then(onClose)}>
            <div className="grow title">{m.name}</div>
            {m.id === mine && <span>✔</span>}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
