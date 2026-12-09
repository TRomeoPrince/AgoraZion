/* ECHO Activity: an automatic, bounded log of meaningful record changes.
   Kept under its own storage key so it never touches the project-echo:v1 backup
   schema. Entries are always source:'auto'; hand-written milestones stay in the
   Timeline as the person's own memories. Letters are never named in the log. */

export const ACTIVITY_KEY = 'project-echo:activity:v1';
export const ACTIVITY_LIMIT = 200;
export const BULK_THRESHOLD = 8;
export const COALESCE_MS = 10 * 60 * 1000;

const KINDS = ['project', 'idea', 'milestone', 'letter', 'tool', 'bulk', 'workspace'];
const ACTIONS = ['created', 'updated', 'deleted', 'moved', 'bulk'];
const WORKSPACE_FOR = { project: 'universe', idea: 'lab', milestone: 'timeline', letter: 'vault', tool: 'tools', bulk: 'settings' };
const WORKSPACE_ROUTES = new Set(['engineering', 'prince-os', 'lumen', 'little-universe']);

const clip = (value, max) => String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);

const COLLECTIONS = [
  ['project', 'projects', item => item.name, item => item.name],
  ['idea', 'ideas', item => item.title, item => `${item.title}|${item.stage}`],
  ['milestone', 'milestones', item => item.title, item => `${item.title}|${item.date}`],
  ['tool', 'tools', item => item.name, item => `${item.name}|${item.launchUrl}|${item.sourceUrl}`],
  ['letter', 'letters', () => '', item => `${item.title}|${item.unlockAt}`]
];

/* id -> { subject, signature, stage } per collection. Cheap and free of record bodies. */
export function snapshotState(state) {
  const snap = {};
  for (const [kind, key, subject, signature] of COLLECTIONS) {
    snap[kind] = new Map((Array.isArray(state?.[key]) ? state[key] : [])
      .filter(item => item && typeof item.id === 'string')
      .map(item => [item.id, { subject: clip(subject(item), 80), signature: signature(item), stage: item.stage }]));
  }
  return snap;
}

export function diffSnapshots(prev, next, at = new Date().toISOString()) {
  const events = [];
  const push = (kind, action, subject, detail = '') => events.push({ kind, action, subject: kind === 'letter' ? '' : subject, detail: clip(detail, 80), at });
  for (const [kind] of COLLECTIONS) {
    const before = prev?.[kind] || new Map();
    const after = next?.[kind] || new Map();
    for (const [id, now] of after) {
      const was = before.get(id);
      if (!was) push(kind, 'created', now.subject);
      else if (was.signature !== now.signature) {
        if (kind === 'idea' && was.stage !== now.stage) push(kind, 'moved', now.subject, `${was.stage} → ${now.stage}`);
        else push(kind, 'updated', now.subject);
      }
    }
    for (const [id, was] of before) if (!after.has(id)) push(kind, 'deleted', was.subject);
  }
  if (events.length > BULK_THRESHOLD) {
    return [{ kind: 'bulk', action: 'bulk', subject: '', detail: `${events.length} records changed at once (import, reset or restore)`, at }];
  }
  return events;
}

export function normalizeActivity(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw) {
    if (!item || !KINDS.includes(item.kind) || !ACTIONS.includes(item.action)) continue;
    const time = Date.parse(item.at);
    if (!Number.isFinite(time)) continue;
    const workspace = item.kind === 'workspace'
      ? (WORKSPACE_ROUTES.has(item.workspace) ? item.workspace : '')
      : WORKSPACE_FOR[item.kind];
    if (!workspace) continue;
    out.push({
      id: clip(item.id, 60) || `${time}-${out.length}`,
      kind: item.kind, action: item.action,
      subject: item.kind === 'letter' ? '' : clip(item.subject, 80),
      detail: clip(item.detail, 120),
      at: new Date(time).toISOString(),
      workspace,
      source: 'auto'
    });
  }
  return out.slice(0, ACTIVITY_LIMIT);
}

/* Newest first. Repeated edits to the same record within 10 minutes collapse into one entry. */
export function appendActivity(log, events, nextId = () => Math.random().toString(36).slice(2, 10)) {
  let result = normalizeActivity(log);
  for (const event of events || []) {
    const [entry] = normalizeActivity([{ ...event, id: `${Date.parse(event.at)}-${nextId()}` }]);
    if (!entry) continue;
    const last = result[0];
    if (entry.action === 'updated' && last && last.action === 'updated' && last.kind === entry.kind && last.subject === entry.subject
      && Date.parse(entry.at) - Date.parse(last.at) <= COALESCE_MS) {
      result = [entry, ...result.slice(1)];
    } else result = [entry, ...result];
  }
  return result.slice(0, ACTIVITY_LIMIT);
}

export function describeActivity(entry) {
  if (entry.kind === 'workspace') return `${entry.subject || 'A workspace'} was updated`;
  const noun = { project: 'project', idea: 'idea', milestone: 'milestone', letter: 'letter', tool: 'tool' }[entry.kind];
  if (entry.kind === 'bulk') return entry.detail || 'Many records changed at once';
  if (entry.kind === 'letter') return { created: 'A letter was sealed', updated: 'A letter was edited', deleted: 'A letter was removed' }[entry.action] || 'A letter changed';
  const verb = { created: 'added', updated: 'updated', deleted: 'removed', moved: 'moved' }[entry.action] || 'changed';
  const tail = entry.action === 'moved' && entry.detail ? ` (${entry.detail})` : '';
  return `${noun[0].toUpperCase()}${noun.slice(1)} ${verb}: ${entry.subject}${tail}`;
}

export function loadActivity(storage) {
  try { return normalizeActivity(JSON.parse(storage.getItem(ACTIVITY_KEY) || '[]')); } catch { return []; }
}
export function persistActivity(storage, log) {
  try { storage.setItem(ACTIVITY_KEY, JSON.stringify(log)); return true; } catch { return false; }
}


/* Filter the bounded activity stream without mutating the persisted log. */
export function filterActivity(log, options = {}) {
  const workspace = typeof options.workspace === 'string' ? options.workspace : 'all';
  const range = ['7d', '30d', 'all'].includes(options.range) ? options.range : 'all';
  const now = Number.isFinite(options.now) ? options.now : Date.now();
  const cutoff = range === '7d' ? now - 7 * 86400000 : range === '30d' ? now - 30 * 86400000 : -Infinity;
  return normalizeActivity(log).filter(item => (workspace === 'all' || item.workspace === workspace) && Date.parse(item.at) >= cutoff);
}
export function summarizeActivity(log) {
  const clean = normalizeActivity(log), byWorkspace = {};
  for (const item of clean) {
    const current = byWorkspace[item.workspace] || { count: 0, latest: item.at };
    current.count += 1;
    if (Date.parse(item.at) > Date.parse(current.latest)) current.latest = item.at;
    byWorkspace[item.workspace] = current;
  }
  return { total: clean.length, byWorkspace };
}
