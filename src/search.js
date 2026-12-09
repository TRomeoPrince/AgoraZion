/* ECHO Search: a pure index over data the shell owns, plus a validated contract
   for other workspaces to publish entries. It never reads another workspace's
   storage. Locked letters are excluded entirely (same rule LUMEN applies). */
import { WORKSPACES, isRoute, workspaceCatalogEntry } from './registry.js';
import { isUnlocked } from './storage.js';

export const EXTERNAL_TYPES = ['note', 'memory', 'document', 'repository', 'task', 'other'];
export const EXTERNAL_LIMIT = 500;

const clip = (value, max) => String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);

export const fold = text => String(text ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function buildIndex(state, { today } = {}) {
  const entries = [];
  const add = (type, id, title, subtitle, route, open, keywords = '') => {
    if (!title) return;
    entries.push({ id: `${type}:${id}`, type, title: clip(title, 120), subtitle: clip(subtitle, 160), route, open, keywords: fold(keywords) });
  };
  for (const w of WORKSPACES) {
    const catalog = workspaceCatalogEntry(w.route);
    if (catalog && catalog.navigable) add('workspace', w.route, w.label, catalog.description, w.route, null, `${w.route} ${catalog.category} ${catalog.capabilities.join(' ')}`);
  }
  for (const p of state?.projects || []) add('project', p.id, p.name, [p.category, p.status, p.year].filter(Boolean).join(' · '), 'universe', { action: 'project-detail', id: p.id }, `${p.description || ''} ${p.category || ''}`);
  for (const i of state?.ideas || []) add('idea', i.id, i.title, `Idea · ${i.stage || ''}`, 'lab', null, `${i.description || ''} ${i.tag || ''}`);
  for (const m of state?.milestones || []) add('milestone', m.id, m.title, `Milestone · ${m.date || ''}`, 'timeline', null, `${m.description || ''} ${m.category || ''}`);
  for (const t of state?.tools || []) add('tool', t.id, t.name, `Tool · ${t.category || ''}`, 'tools', null, `${t.description || ''} ${t.category || ''}`);
  for (const l of state?.letters || []) {
    if (!l || l.unlockAt == null || !isUnlocked(l, today)) continue; // sealed letters never appear
    add('letter', l.id, l.title, `Letter · ${l.date || ''}`, 'vault', { action: 'read-letter', id: l.id });
  }
  return entries;
}

/* Returns a score > 0 when every query token matches, else 0. Title matches outrank keyword matches. */
export function scoreEntry(entry, query) {
  const tokens = fold(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return 0;
  const title = fold(entry.title);
  const words = title.split(/[^a-z0-9]+/).filter(Boolean);
  const extra = `${fold(entry.subtitle)} ${entry.keywords || ''}`;
  let total = 0;
  for (const token of tokens) {
    let best = 0;
    if (title === token) best = 100;
    else if (title.startsWith(token)) best = 80;
    else if (words.some(word => word.startsWith(token))) best = 60;
    else if (title.includes(token)) best = 40;
    else if (extra.includes(token)) best = 15;
    if (!best) return 0;
    total += best;
  }
  return total / tokens.length;
}

export function search(entries, query, limit = 12) {
  return entries
    .map((entry, order) => ({ entry, order, score: scoreEntry(entry, query) }))
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, limit)
    .map(item => item.entry);
}

/* Contract for workspaces: window.parent.postMessage({ type: 'agora:search-index', version: 1,
   entries: [{ key, title, subtitle?, kind? }] }, location.origin). The shell supplies the workspace
   identity itself (never trusting the message) and routes results to that workspace. */
export function sanitizeExternalEntries(workspaceRoute, message) {
  if (!isRoute(workspaceRoute) || !message || message.type !== 'agora:search-index' || message.version !== 1 || !Array.isArray(message.entries)) {
    return { entries: [], rejected: 0, ok: false };
  }
  const workspace = WORKSPACES.find(w => w.route === workspaceRoute);
  const seen = new Set();
  const entries = [];
  let rejected = 0;
  for (const raw of message.entries.slice(0, EXTERNAL_LIMIT * 2)) {
    const key = clip(raw?.key, 64);
    const title = clip(raw?.title, 120);
    if (!raw || typeof raw !== 'object' || !key || !title || seen.has(key) || entries.length >= EXTERNAL_LIMIT) { rejected += 1; continue; }
    seen.add(key);
    const kind = EXTERNAL_TYPES.includes(raw.kind) ? raw.kind : 'other';
    entries.push({ id: `external:${workspaceRoute}:${key}`, type: 'external', title, subtitle: clip(raw.subtitle || `${workspace.label} · ${kind}`, 160), route: workspaceRoute, open: null, keywords: fold(clip(raw.keywords, 600)) });
  }
  return { entries, rejected, ok: true };
}
