/** is_hidden = Geräte-Konto (z. B. Tablet): darf als Admin eintragen, taucht aber nirgends als Mitglied auf */
export type Member = { id: string; name: string; is_admin: boolean; is_hidden?: boolean; /** Super-Admin: darf alles */ is_super?: boolean; /** Schatzmeister: darf Zahlungen als bezahlt markieren */ is_treasurer?: boolean; /** Titel, z. B. „Schatzmeister“ */ title?: string | null; /** Profilfoto */ avatar_url?: string | null; /** passiv: nimmt nicht an Abenden teil */ is_passive?: boolean; /** Geburtstag YYYY-MM-DD */ birthday?: string | null; /** darf Strafen löschen (ohne Super-Admin zu sein) */ can_delete_fines?: boolean };
export type EventStatus = 'geplant' | 'laufend' | 'geschlossen';
export type ClubEvent = {
  id: string;
  date: string;
  time: string;
  title: string;
  status: EventStatus;
  /** Doppel-WM (Teams à 2). null/undefined = automatisch: jede 3. Dart-WM */
  is_double?: boolean | null;
  /** Gastspieler nur für diesen Abend (keine Punkte, keine Strafen) */
  guests?: string[] | null;
  /** Plätze der Gäste bei einer Einzel-WM (Name → Platz); Gäste fallen aus der Wertung */
  guest_places?: Record<string, number> | null;
  /** Zeitpunkt des Abschließens (für die Abstimmung „Spieler der WM“) */
  closed_at?: string | null;
  /** Live-Link (z. B. 3K-Darts-Liveticker), von Admins eingetragen */
  live_url?: string | null;
};
export type RSVP = 'dabei' | 'abgesagt';
export type Attendance = { event_id: string; member_id: string; status: RSVP };
export type CatalogItem = {
  id: string;
  name: string;
  amount: number;
  active: boolean;
  /** Abschnitt im Katalog, z. B. „Im Spiel“ */
  category?: string;
  /** true = wird allen Anwesenden eingetragen (z. B. 180, High Finish) */
  for_all?: boolean;
  sort?: number;
};
export type Fine = {
  id: string;
  event_id: string;
  member_id: string;
  name: string;
  amount: number;
  created_at: string;
  paid: boolean;
  /** 'platz' = automatische Platzierungsgebühr, sonst Strafe aus dem Katalog */
  kind?: 'strafe' | 'platz' | 'abwesend';
};
export type Placement = { event_id: string; member_id: string; place: number };
/** member_id = Mitglied, guest = Name eines Gastes */
/** Notiz am Schwarzen Brett */
export type BoardPost = { id: string; author_id: string; text: string; created_at: string };
/** eigene Stimme bei „Spieler der WM“ (Stimmen der anderen bleiben geheim) */
export type Vote = { event_id: string; member_id: string };
/** Ergebnis einer beendeten Abstimmung */
export type VoteResult = { event_id: string; member_id: string; votes: number };
/** geworfene 180 bzw. High Finish (für Rekorde) */
export type Throw = { id: string; event_id: string; member_id: string; kind: '180' | 'hf'; score: number | null; created_at: string };
export type CashEntry = { id: string; date: string; amount: number; note: string };
export type TeamEntry = { event_id: string; member_id?: string | null; guest?: string | null; team: number };
/** Punkte je WM aus der Zeit vor der App (z. B. 2021) */
export type HistoryWm = { year: number; wm: number; name: string; points: number };
export type HistoryRow = { year: number; name: string; points: number; evenings: number };
export type RosterEntry = { name: string; is_admin: boolean; is_super?: boolean; is_passive?: boolean; title?: string | null };
export type Settings = { paypal_me: string; invite_code: string };

export type Snapshot = {
  /** nur echte Mitglieder (ohne Geräte-Konten) */
  members: Member[];
  /** alle Konten inkl. Geräte-Konten */
  accounts?: Member[];
  events: ClubEvent[];
  attendance: Attendance[];
  catalog: CatalogItem[];
  fines: Fine[];
  placements: Placement[];
  settings: Settings;
  /** Namensliste: nur diese Namen dürfen sich registrieren */
  roster?: RosterEntry[];
  /** Ranglisten-Stand aus der Zeit vor der App (z. B. 2025, 2026) */
  history?: HistoryRow[];
  /** Punkte je WM vor der App */
  historyWms?: HistoryWm[];
  /** von Hand angepasste Doppel-WM-Teams (sonst automatisch) */
  teams?: TeamEntry[];
  /** Kassenbuch: Übertrag, Einzahlungen (+) und Ausgaben (−) */
  cash?: CashEntry[];
  /** Schwarzes Brett */
  posts?: BoardPost[];
  /** 180er und High Finishes */
  throws?: Throw[];
  /** meine Stimmen */
  myVotes?: Vote[];
  /** Ergebnisse beendeter Abstimmungen */
  voteResults?: VoteResult[];
};

export interface Backend {
  mode: 'demo' | 'live';
  currentUserId(): Promise<string | null>;
  signIn(name: string, password: string): Promise<void>;
  signUp(name: string, password: string, invite: string, birthday: string): Promise<void>;
  setMyBirthday(birthday: string): Promise<void>;
  addPost(text: string): Promise<void>;
  deletePost(id: string): Promise<void>;
  /** Stimme für „Spieler der WM“ abgeben oder ändern */
  vote(eventId: string, memberId: string): Promise<void>;
  signOut(): Promise<void>;
  load(): Promise<Snapshot>;
  setAttendance(eventId: string, status: RSVP | null): Promise<void>;
  addFine(eventId: string, memberId: string, item: CatalogItem): Promise<void>;
  /** 180 oder High Finish für die Rekorde festhalten */
  addThrow(eventId: string, memberId: string, kind: '180' | 'hf', score: number | null): Promise<void>;
  deleteThrow(id: string): Promise<void>;
  /** Abwesenheits-Strafen eines Abends neu setzen (Ø der Anwesenden) */
  setAbsenceFines(eventId: string, list: { member_id: string; amount: number }[]): Promise<void>;
  deleteFine(id: string): Promise<void>;
  setFinesPaid(ids: string[], paid: boolean): Promise<void>;
  saveCatalogItem(item: Omit<CatalogItem, 'id'> & { id?: string }): Promise<void>;
  deleteCatalogItem(id: string): Promise<void>;
  /** fee_place = Platz in der Wertung (ohne Gäste), bestimmt die Gebühr */
  savePlacements(eventId: string, placements: { member_id: string; place: number; fee_place?: number }[], guestPlaces?: Record<string, number>): Promise<void>;
  setEventStatus(eventId: string, status: EventStatus): Promise<void>;
  setEventDouble(eventId: string, isDouble: boolean): Promise<void>;
  /** ids: Mitglieds-ID oder 'gast:Name' */
  saveTeams(eventId: string, teams: { id: string; team: number }[] | null): Promise<void>;
  setGuests(eventId: string, guests: string[]): Promise<void>;
  /** Live-Link setzen oder löschen (alle Admins) */
  setLiveUrl(eventId: string, url: string | null): Promise<void>;
  saveEvent(ev: Omit<ClubEvent, 'id' | 'status'> & { id?: string }): Promise<void>;
  setAdmin(memberId: string, isAdmin: boolean): Promise<void>;
  setSuper(memberId: string, isSuper: boolean): Promise<void>;
  setTitle(memberId: string, title: string | null): Promise<void>;
  setCanDeleteFines(memberId: string, allowed: boolean): Promise<void>;
  /** eigenes Profilfoto hochladen (null = entfernen) */
  setMyPhoto(photo: Blob | null): Promise<void>;
  saveCash(entry: Omit<CashEntry, 'id'> & { id?: string }): Promise<void>;
  deleteCash(id: string): Promise<void>;
  setHidden(memberId: string, hidden: boolean): Promise<void>;
  setPassive(memberId: string, passive: boolean): Promise<void>;
  saveRosterEntry(entry: RosterEntry): Promise<void>;
  deleteRosterEntry(name: string): Promise<void>;
  renameMe(name: string): Promise<void>;
  changePassword(password: string): Promise<void>;
  saveSettings(s: Partial<Settings>): Promise<void>;
}
