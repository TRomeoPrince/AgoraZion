/* Phase 3: user-authored cross-workspace links.
   This index stores labels and destinations only. It never copies workspace records. */
export const CONNECTION_KEY = 'project-echo:connections:v1';
export const CONNECTION_LIMIT = 300;
export const CONNECTION_SPACES = Object.freeze({
  home: 'Overview', universe: 'The Universe', tools: 'Toolbox', engineering: 'CONTINUUM',
  'prince-os': 'PRINCE OS', 'prince-ai': 'PrinceAI / SENTINEL',
  'little-universe': 'Little Universe', lumen: 'LUMEN',
  timeline: 'Time Machine', lab: 'Idea Laboratory', vault: 'Legacy Vault', settings: 'Settings'
});
const clip = (value, max) => String(value ?? '').replace(/[\\u0000-\\u001f\\u007f]/g, ' ').trim().slice(0, max);
const cleanUrl = value => {
  if (!value) return '';
  try { const url = new URL(String(value).trim()); return ['http:', 'https:'].includes(url.protocol) ? url.href : ''; }
  catch { return ''; }
};
export function normalizeConnections(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set(), out = [];
  for (const item of raw.slice(0, CONNECTION_LIMIT * 2)) {
    if (!item || typeof item !== 'object') continue;
    const id = clip(item.id, 100), title = clip(item.title, 120);
    const from = clip(item.from, 40), to = clip(item.to, 40);
    if (!Number.isFinite(Date.parse(item.createdAt))) continue;
    const createdAt = new Date(item.createdAt).toISOString();
    const url = cleanUrl(item.url);
    if (!id || seen.has(id) || !title || !Object.hasOwn(CONNECTION_SPACES, from) || !Object.hasOwn(CONNECTION_SPACES, to) || from === to || (item.url && !url)) continue;
    seen.add(id);
    out.push({ id, title, from, to, url, createdAt });
    if (out.length >= CONNECTION_LIMIT) break;
  }
  return out;
}
export function createConnection(input, id = () => Math.random().toString(36).slice(2, 12), now = () => new Date().toISOString()) {
  const title = clip(input?.title, 120), from = clip(input?.from, 40), to = clip(input?.to, 40);
  const rawUrl = clip(input?.url, 2048), url = cleanUrl(rawUrl);
  if (!title) throw new Error('Give this connection a short title.');
  if (!Object.hasOwn(CONNECTION_SPACES, from) || !Object.hasOwn(CONNECTION_SPACES, to) || from === to) throw new Error('Choose two different Agora Zion spaces.');
  if (rawUrl && !url) throw new Error('Use a full http:// or https:// link, or leave the link empty.');
  return { id: clip(id(), 100), title, from, to, url, createdAt: now() };
}
export function loadConnections(storage) {
  try { return normalizeConnections(JSON.parse(storage.getItem(CONNECTION_KEY) || '[]')); } catch { return []; }
}
export function persistConnections(storage, connections) {
  try { storage.setItem(CONNECTION_KEY, JSON.stringify(normalizeConnections(connections))); return true; } catch { return false; }
}
