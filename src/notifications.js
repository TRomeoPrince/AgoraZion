/* ECHO Notifications: a local-only notification list. There is no backend, so it
   only reports things that are true on this device: recent record changes, letters
   that have just unlocked, and a backup reminder. Letters are never named. Read
   state and preferences live under their own key (project-echo:notifications:v1). */
import { describeActivity } from './activity.js';
import { isUnlocked } from './storage.js';

export const NOTIFY_KEY = 'project-echo:notifications:v1';
export const BACKUP_REMIND_DAYS = 14;
export const LETTER_WINDOW_DAYS = 7;
export const MAX_ACTIVITY = 8;
export const MAX_READ_IDS = 300;
const DAY = 86400000;

const isoOrEmpty = value => { const t = Date.parse(value); return Number.isFinite(t) ? new Date(t).toISOString() : ''; };

export function normalizeMeta(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const prefs = r.prefs && typeof r.prefs === 'object' ? r.prefs : {};
  return {
    lastExportAt: isoOrEmpty(r.lastExportAt),
    read: (Array.isArray(r.read) ? r.read : []).filter(id => typeof id === 'string' && id.length <= 120).slice(-MAX_READ_IDS),
    prefs: { activity: prefs.activity !== false, letter: prefs.letter !== false, backup: prefs.backup !== false }
  };
}

const dayNumber = iso => { const [y, m, d] = String(iso).split('-').map(Number); return Date.UTC(y, (m || 1) - 1, d || 1) / DAY; };

export function buildNotifications({ activity = [], letters = [], meta, now = new Date(), today } = {}) {
  const m = normalizeMeta(meta);
  const read = new Set(m.read);
  const list = [];
  const push = item => list.push({ ...item, unread: !read.has(item.id) });

  if (m.prefs.activity) {
    for (const a of activity.slice(0, MAX_ACTIVITY)) {
      push({ id: `activity:${a.id}`, kind: 'activity', importance: 'normal', title: describeActivity(a), detail: '', at: a.at, route: a.workspace });
    }
  }
  if (m.prefs.letter) {
    const todayKey = today || now.toISOString().slice(0, 10);
    for (const l of letters) {
      if (!l || typeof l.id !== 'string' || typeof l.unlockAt !== 'string' || !isUnlocked(l, todayKey)) continue;
      // Only letters the person sealed earlier for a later day; never the built-in gift letter.
      if (l.createdBy === 'echo' || typeof l.date !== 'string' || !(l.date < l.unlockAt)) continue;
      const age = dayNumber(todayKey) - dayNumber(l.unlockAt);
      if (!(age >= 0 && age <= LETTER_WINDOW_DAYS)) continue;
      push({ id: `letter:${l.id}`, kind: 'letter', importance: 'attention', title: 'A letter you sealed is ready to open', detail: age === 0 ? 'Unlocked today' : `Unlocked ${age} day${age === 1 ? '' : 's'} ago`, at: new Date(`${l.unlockAt}T00:00:00Z`).toISOString(), route: 'vault' });
    }
  }
  if (m.prefs.backup && activity.length > 0) {
    const last = m.lastExportAt ? Date.parse(m.lastExportAt) : 0;
    const overdue = !last || now.getTime() - last > BACKUP_REMIND_DAYS * DAY;
    if (overdue) {
      const days = last ? Math.floor((now.getTime() - last) / DAY) : null;
      const cycle = Math.floor(now.getTime() / (BACKUP_REMIND_DAYS * DAY));
      push({ id: `backup:${m.lastExportAt || 'never'}:${cycle}`, kind: 'backup', importance: 'attention', title: 'Back up your universe', detail: days === null ? 'You have not downloaded a backup yet.' : `Your last backup was ${days} days ago.`, at: now.toISOString(), route: null, action: 'export' });
    }
  }
  return list.sort((a, b) => (b.importance === 'attention') - (a.importance === 'attention') || Date.parse(b.at) - Date.parse(a.at));
}

export const unreadCount = list => list.filter(item => item.unread).length;

export function markAllRead(meta, list) {
  const m = normalizeMeta(meta);
  return { ...m, read: [...new Set([...m.read, ...list.map(item => item.id)])].slice(-MAX_READ_IDS) };
}

export function markNotificationRead(meta, id) {
  if (typeof id !== 'string' || !id || id.length > 120) return normalizeMeta(meta);
  const m = normalizeMeta(meta);
  return { ...m, read: [...new Set([...m.read, id])].slice(-MAX_READ_IDS) };
}

export function loadMeta(storage) { try { return normalizeMeta(JSON.parse(storage.getItem(NOTIFY_KEY) || '{}')); } catch { return normalizeMeta({}); } }
export function persistMeta(storage, meta) { try { storage.setItem(NOTIFY_KEY, JSON.stringify(normalizeMeta(meta))); return true; } catch { return false; } }
