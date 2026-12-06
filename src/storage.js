import { DEFAULT_STATE, CATEGORIES, STATUSES, TOOL_CATEGORIES } from './data.js';
export const STORAGE_KEY = 'project-echo:v1';
export const MAX_TEXT = 12000;
const clone = value => JSON.parse(JSON.stringify(value));
export function safeUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  try {
    const u = new URL(raw.trim());
    return ['https:', 'http:'].includes(u.protocol) ? u.href : '';
  } catch { return ''; }
}
function cleanString(v, max = 320) { return typeof v === 'string' ? v.slice(0, max) : ''; }
function cleanId(v) { return cleanString(v, 100).replace(/[^\w-]/g, ''); }
function cleanDate(v) {
  if (typeof v !== 'string') return '';
  if (/^\d{4}$/.test(v)) return v;
  if (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T12:00:00'))) return v;
  return '';
}
function cleanPosition(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (!['x', 'y', 'z'].every(axis => Number.isFinite(value[axis]))) return null;
  const coordinate = number => Math.max(-2.25, Math.min(2.25, number));
  return { x: coordinate(value.x), y: coordinate(value.y), z: coordinate(value.z) };
}
function cleanRotation(value) {
  return Number.isFinite(value) ? ((value % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) : 0;
}
function cleanTilt(value) {
  return Number.isFinite(value) ? Math.max(-1.35, Math.min(1.35, value)) : 0;
}
export function normalizeState(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || input.schema !== 1) throw new Error('This is not a compatible Echo backup.');
  const defaults = clone(DEFAULT_STATE);
  const profile = input.profile && typeof input.profile === 'object' ? input.profile : {};
  const projectIds = new Set();
  const projects = (Array.isArray(input.projects) ? input.projects : defaults.projects).slice(0, 500).map(p => {
    const id = cleanId(p?.id); if (!id || projectIds.has(id)) return null; projectIds.add(id);
    return { id, name: cleanString(p?.name, 100) || 'Untitled project', description: cleanString(p?.description, 2000), category: CATEGORIES[p?.category] ? p.category : 'creative', status: STATUSES.includes(p?.status) ? p.status : 'Exploring', url: safeUrl(p?.url), year: cleanDate(p?.year) || '2026', featured: !!p?.featured, position: cleanPosition(p?.position), rotation: cleanRotation(p?.rotation), tilt: cleanTilt(p?.tilt) };
  }).filter(Boolean);
  const toolIds = new Set();
  const tools = (Array.isArray(input.tools) ? input.tools : defaults.tools).slice(0, 200).map(t => {
    const id = cleanId(t?.id);
    if (!id || toolIds.has(id)) return null;
    toolIds.add(id);
    const name = cleanString(t?.name, 100) || 'Untitled tool';
    const launchUrl = safeUrl(t?.launchUrl);
    const sourceUrl = safeUrl(t?.sourceUrl);
    if (!launchUrl && !sourceUrl) return null;
    return {
      id, name,
      description: cleanString(t?.description, 1200),
      category: TOOL_CATEGORIES.includes(t?.category) ? t.category : 'Other',
      icon: cleanString(t?.icon, 8) || '✧',
      launchUrl, sourceUrl,
      publishUrl: safeUrl(t?.publishUrl),
      builtIn: !!t?.builtIn,
    };
  }).filter(Boolean);
  const milestoneIds = new Set();
  const milestones = (Array.isArray(input.milestones) ? input.milestones : defaults.milestones).slice(0, 1000).map(m => {
    const id = cleanId(m?.id); if (!id || milestoneIds.has(id)) return null; milestoneIds.add(id);
    return { id, title: cleanString(m?.title, 150) || 'Untitled moment', date: cleanDate(m?.date) || '2026', description: cleanString(m?.description, 3000), category: CATEGORIES[m?.category] ? m.category : 'creative', projectId: cleanId(m?.projectId), createdBy: m?.createdBy === 'echo' ? 'echo' : 'you' };
  }).filter(Boolean);
  const ideaIds = new Set();
  const ideas = (Array.isArray(input.ideas) ? input.ideas : defaults.ideas).slice(0, 1000).map(i => {
    const id = cleanId(i?.id); if (!id || ideaIds.has(id)) return null; ideaIds.add(id);
    return { id, title: cleanString(i?.title, 150) || 'Untitled idea', description: cleanString(i?.description, 3000), stage: ['spark','building','shipped'].includes(i?.stage) ? i.stage : 'spark', tag: cleanString(i?.tag, 60), source: cleanString(i?.source, 80) };
  }).filter(Boolean);
  const letterIds = new Set();
  const letters = (Array.isArray(input.letters) ? input.letters : defaults.letters).slice(0, 1000).map(l => {
    const id = cleanId(l?.id); if (!id || letterIds.has(id)) return null; letterIds.add(id);
    return { id, title: cleanString(l?.title, 150) || 'Untitled letter', date: cleanDate(l?.date) || todayISO(), unlockAt: cleanDate(l?.unlockAt) || todayISO(), from: cleanString(l?.from, 120), text: cleanString(l?.text, MAX_TEXT), createdBy: l?.createdBy === 'echo' ? 'echo' : 'you' };
  }).filter(Boolean);
  const intentions = {};
  if (input.intentions && typeof input.intentions === 'object' && !Array.isArray(input.intentions)) {
    for (const [key, value] of Object.entries(input.intentions).slice(-365)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(key)) intentions[key] = cleanString(value, 320);
    }
  }
  const github = input.github && typeof input.github === 'object' ? input.github : {};
  return { schema: 1,
    profile: { name: cleanString(profile.name, 60) || defaults.profile.name, github: cleanString(profile.github, 39).replace(/[^\w-]/g, '') || defaults.profile.github, theme: ['light','dark','continuum-light','continuum-dark','little-universe-light','little-universe-dark'].includes(profile.theme) ? profile.theme : 'light', reducedMotion: !!profile.reducedMotion },
    projects, tools, milestones, ideas, letters, intentions, achievements: [],
    github: { checkedAt: typeof github.checkedAt === 'string' ? github.checkedAt : null, repoCount: Number.isInteger(github.repoCount) && github.repoCount >= 0 ? github.repoCount : null, recent: (Array.isArray(github.recent) ? github.recent : []).slice(0, 6).map(r => ({ name: cleanString(r?.name, 100), url: safeUrl(r?.url), description: cleanString(r?.description, 300), updated: cleanString(r?.updated, 40) })) },
  };
}
export function todayISO(date = new Date()) {
  const y = date.getFullYear(), m = String(date.getMonth()+1).padStart(2,'0'), d = String(date.getDate()).padStart(2,'0');
  return `${y}-${m}-${d}`;
}
export function loadState(storage = globalThis.localStorage) {
  try { const saved = storage.getItem(STORAGE_KEY); return saved ? normalizeState(JSON.parse(saved)) : normalizeState(clone(DEFAULT_STATE)); }
  catch { return normalizeState(clone(DEFAULT_STATE)); }
}
export function persistState(state, storage = globalThis.localStorage) {
  try { storage.setItem(STORAGE_KEY, JSON.stringify(normalizeState(state))); return true; }
  catch { return false; }
}
export function uniqueId() {
  return (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/[^\w-]/g,'');
}
export function isUnlocked(letter, today = todayISO()) { return letter.unlockAt <= today; }
