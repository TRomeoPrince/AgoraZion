/** LUMEN's dependency-free, testable data model. No network calls, ever. */
export const SCHEMA_VERSION = 1;
export const CATEGORIES = Object.freeze(['Memory', 'Idea', 'Victory', 'Gratitude', 'Keepsake']);
export const SPARKS = Object.freeze([
  'You do not have to see the whole staircase to take the next step.',
  'Some of your best chapters will begin as ordinary Tuesdays.',
  'Small beginnings count. They always did.',
  'Make something today that your future self will smile at.',
  'You are allowed to grow in a direction you never planned.',
  'The little things are often the whole story.',
  'An unfinished idea is still proof you dared to imagine it.',
  'Let today be a page, not the whole book.',
  'Progress is allowed to be quiet.',
  'There is room for wonder, even on a busy day.',
  'Keep the moments that make the ordinary feel extraordinary.',
  'You can begin again without beginning from nothing.'
]);

export function localDate(value = new Date()) {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) throw new TypeError('Invalid date');
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function validDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const check = new Date(Date.UTC(y, m - 1, d));
  return check.getUTCFullYear() === y && check.getUTCMonth() + 1 === m && check.getUTCDate() === d;
}

export function addDays(day, amount) {
  if (!validDay(day)) throw new TypeError('Invalid date');
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

export function safeText(value, max = 250) {
  return typeof value === 'string' ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max) : '';
}

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}

function validInstant(value) {
  return typeof value === 'string' && value.length <= 40 && !Number.isNaN(Date.parse(value));
}

export function normalizeRecord(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (raw.kind !== 'moment' && raw.kind !== 'letter') return null;
  const id = safeText(raw.id, 100);
  const title = safeText(raw.title, 90);
  const body = safeText(raw.body, 5000);
  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(id) || !title || !body) return null;
  const createdAt = validInstant(raw.createdAt) ? new Date(raw.createdAt).toISOString() : new Date(0).toISOString();
  const updatedAt = validInstant(raw.updatedAt) ? new Date(raw.updatedAt).toISOString() : createdAt;
  if (raw.kind === 'moment') {
    if (!validDay(raw.occurredOn)) return null;
    return { id, kind: 'moment', title, body, category: CATEGORIES.includes(raw.category) ? raw.category : 'Memory', occurredOn: raw.occurredOn, createdAt, updatedAt };
  }
  if (!validDay(raw.openOn)) return null;
  return { id, kind: 'letter', title, body, openOn: raw.openOn, createdAt, updatedAt };
}

export function makeRecord(fields, existing = null, now = new Date()) {
  const moment = fields.kind !== 'letter';
  const nowString = now.toISOString();
  const id = existing?.id || (globalThis.crypto?.randomUUID?.() ?? `lumen_${Date.now()}_${Math.random().toString(36).slice(2)}`);
  const raw = {
    id,
    kind: moment ? 'moment' : 'letter',
    title: fields.title,
    body: fields.body,
    category: fields.category,
    occurredOn: fields.occurredOn || localDate(now),
    openOn: fields.openOn,
    createdAt: existing?.createdAt || nowString,
    updatedAt: nowString
  };
  const record = normalizeRecord(raw);
  if (!record) throw new Error('Add a title and a message, and choose a valid date.');
  if (record.kind === 'letter' && (!existing || existing.kind !== 'letter') && record.openOn <= localDate(now)) {
    throw new Error('Choose a date in the future for your letter.');
  }
  return record;
}

export function isUnlocked(record, today = localDate()) {
  return record.kind === 'moment' || record.openOn <= today;
}

export function daysUntil(day, today = localDate()) {
  if (!validDay(day) || !validDay(today)) return 0;
  const diff = Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`);
  return Math.max(0, Math.round(diff / 86400000));
}

export function nextLetter(records, today = localDate()) {
  return records.filter(r => r.kind === 'letter' && !isUnlocked(r, today))
    .sort((a, b) => a.openOn.localeCompare(b.openOn))[0] || null;
}

export function stats(records, today = localDate()) {
  return {
    moments: records.filter(r => r.kind === 'moment').length,
    letters: records.filter(r => r.kind === 'letter').length,
    ready: records.filter(r => r.kind === 'letter' && isUnlocked(r, today)).length,
    next: nextLetter(records, today)
  };
}

export function filterRecords(records, { term = '', category = 'All' } = {}, today = localDate()) {
  const needle = String(term).toLocaleLowerCase().trim();
  return records.filter(r => {
    if (category === 'Letters' && r.kind !== 'letter') return false;
    if (category !== 'All' && category !== 'Letters' && (r.kind !== 'moment' || r.category !== category)) return false;
    // Locked letters must not reveal their body through searching.
    const searchable = `${r.title} ${r.kind === 'moment' ? r.category : 'letter'} ${isUnlocked(r, today) ? r.body : ''}`;
    return searchable.toLocaleLowerCase().includes(needle);
  }).sort((a, b) => (b.createdAt.localeCompare(a.createdAt) || a.title.localeCompare(b.title)));
}

export function dailySpark(day = localDate()) {
  if (!validDay(day)) return SPARKS[0];
  const seed = [...day].reduce((acc, ch) => ((acc * 31) + ch.charCodeAt(0)) >>> 0, 17);
  return SPARKS[seed % SPARKS.length];
}

export function mergeImport(existing, incoming) {
  if (!incoming || typeof incoming !== 'object' || !Array.isArray(incoming.records)) throw new Error('That file is not a LUMEN backup.');
  if (incoming.version !== SCHEMA_VERSION) throw new Error('This backup uses an unsupported version.');
  if (incoming.records.length > 3000) throw new Error('This backup contains too many entries.');
  const seen = new Set(existing.map(r => r.id));
  const records = [...existing];
  let added = 0;
  let skipped = 0;
  for (const item of incoming.records) {
    const clean = normalizeRecord(item);
    if (!clean || seen.has(clean.id)) { skipped++; continue; }
    records.push(clean);
    seen.add(clean.id);
    added++;
  }
  return { records, added, skipped };
}

export function exportBackup(records, now = new Date()) {
  return JSON.stringify({ app: 'LUMEN', version: SCHEMA_VERSION, exportedAt: now.toISOString(), records }, null, 2);
}
