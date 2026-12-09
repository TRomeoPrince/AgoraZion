
export const PRIVACY_STORAGE_KEY = 'agora-zion:privacy:v1';
export const CONTEXT_LIMIT_PER_WORKSPACE = 6000;
export const CONTEXT_LIMIT_TOTAL = 18000;

export const SHAREABLE_WORKSPACES = Object.freeze([
  { route: 'engineering', label: 'CONTINUUM' },
  { route: 'prince-os', label: 'PRINCE OS' },
  { route: 'lumen', label: 'LUMEN' },
  { route: 'little-universe', label: 'Little Universe' }
]);
const allowedRoutes = new Set(SHAREABLE_WORKSPACES.map(item => item.route));
const cleanText = (value, limit) => typeof value === 'string'
  ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, limit)
  : '';
const cleanContext = (value, limit) => typeof value === 'string'
  ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ').trim().slice(0, limit)
  : '';

export function defaultPrivacySettings() {
  return Object.fromEntries(SHAREABLE_WORKSPACES.map(({ route }) => [route, { search: false, ai: false }]));
}
export function normalizePrivacySettings(input) {
  const clean = defaultPrivacySettings();
  if (!input || typeof input !== 'object' || Array.isArray(input)) return clean;
  for (const route of allowedRoutes) {
    const value = input[route];
    if (!value || typeof value !== 'object') continue;
    clean[route] = { search: value.search === true, ai: value.ai === true };
  }
  return clean;
}
export function loadPrivacySettings(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(PRIVACY_STORAGE_KEY);
    return raw ? normalizePrivacySettings(JSON.parse(raw)) : defaultPrivacySettings();
  } catch { return defaultPrivacySettings(); }
}
export function savePrivacySettings(settings, storage = globalThis.localStorage) {
  try {
    storage.setItem(PRIVACY_STORAGE_KEY, JSON.stringify(normalizePrivacySettings(settings)));
    return true;
  } catch { return false; }
}
export function setPrivacyPermission(settings, route, capability, enabled) {
  if (!allowedRoutes.has(route) || !['search', 'ai'].includes(capability)) return normalizePrivacySettings(settings);
  const next = normalizePrivacySettings(settings);
  next[route][capability] = enabled === true;
  return next;
}
export function sanitizeWorkspacePayload(route, payload, permissions) {
  if (!allowedRoutes.has(route) || !payload || typeof payload !== 'object' || Array.isArray(payload) || payload.type !== 'agora:workspace-context' || payload.version !== 1) return null;
  const permission = normalizePrivacySettings(permissions)[route];
  const searchEntries = [];
  if (permission.search && Array.isArray(payload.searchEntries)) {
    const seen = new Set();
    for (const item of payload.searchEntries.slice(0, 250)) {
      const key = cleanText(item?.key, 64);
      const title = cleanText(item?.title, 120);
      if (!key || !title || seen.has(key)) continue;
      seen.add(key);
      searchEntries.push({
        key, title,
        subtitle: cleanText(item.subtitle, 140),
        keywords: cleanText(item.keywords, 240),
        kind: ['note','memory','document','repository','task','other'].includes(item.kind) ? item.kind : 'other'
      });
    }
  }
  const aiContext = permission.ai ? cleanContext(payload.aiContext, CONTEXT_LIMIT_PER_WORKSPACE) : '';
  return { searchEntries, aiContext };
}
export function buildAIContext(contexts, permissions) {
  const settings = normalizePrivacySettings(permissions);
  let remaining = CONTEXT_LIMIT_TOTAL;
  const sections = [];
  for (const { route, label } of SHAREABLE_WORKSPACES) {
    if (!settings[route].ai || remaining <= 0) continue;
    const heading = '## ' + label + '\n';
    const available = Math.min(CONTEXT_LIMIT_PER_WORKSPACE - heading.length, remaining - heading.length);
    if (available <= 0) continue;
    const value = cleanContext(contexts?.[route]?.aiContext, CONTEXT_LIMIT_PER_WORKSPACE).slice(0, available);
    if (!value) continue;
    const section = heading + value;
    sections.push(section);
    remaining -= section.length + 2;
  }
  return sections.join('\n\n').slice(0, CONTEXT_LIMIT_TOTAL);
}
export function workspaceRouteForFrame(frame) {
  if (!frame) return null;
  if (frame.id === 'engineering-frame') return 'engineering';
  const route = frame.dataset?.module;
  return allowedRoutes.has(route) ? route : null;
}


/* Build a private-only, metadata-level activity brief from explicitly AI-enabled workspaces.
   No record bodies or event-supplied labels/details are forwarded. */
export function buildWorkspaceIntelligenceContext(contexts, permissions, activityLog = [], now = Date.now()) {
  const settings = normalizePrivacySettings(permissions);
  const base = buildAIContext(contexts, settings);
  const cutoff = now - 90 * 86400000;
  const recentCutoff = now - 14 * 86400000;
  const summaries = [];
  const attention = [];
  for (const { route, label } of SHAREABLE_WORKSPACES) {
    if (!settings[route].ai) continue;
    const events = (Array.isArray(activityLog) ? activityLog : [])
      .filter(item => item && item.kind === 'workspace' && item.action === 'updated'
        && item.workspace === route && Number.isFinite(Date.parse(item.at))
        && Date.parse(item.at) >= cutoff && Date.parse(item.at) <= now)
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
      .slice(0, 6);
    if (!events.length) {
      attention.push(label + ': no workspace activity is recorded in the last 90 days. Check whether activity tracking is connected before inferring inactivity.');
      continue;
    }
    const latestTime = Date.parse(events[0].at);
    const latest = new Date(latestTime).toISOString();
    summaries.push(label + ': ' + events.length + ' recorded workspace update(s) in the last 90 days; most recent ' + latest + '.');
    if (latestTime < recentCutoff) {
      const days = Math.floor((now - latestTime) / 86400000);
      attention.push(label + ': last recorded update was ' + days + ' days ago. This is an attention signal, not proof that a project is stalled; ask whether there is an external blocker or an update that was not captured.');
    }
  }
  const activity = summaries.length
    ? '## Recent workspace activity (metadata only)\n' + summaries.join('\n')
    : '';
  const review = attention.length
    ? '## Workspace attention signals (not verified blockers)\n' + attention.join('\n')
    : '';
  return [base, activity, review].filter(Boolean).join('\n\n').slice(0, CONTEXT_LIMIT_TOTAL + 3600);
}


/* Clear stale in-memory cross-workspace data immediately when a permission is
   revoked. Context objects and the search index are shell-owned caches, not the
   source workspace's own records. */
export function applyWorkspacePrivacyRevocation(route, permissions, contexts, searchIndex) {
  if (!allowedRoutes.has(route)) return false;
  const setting = normalizePrivacySettings(permissions)[route];
  if (!setting.search) searchIndex?.delete?.(route);
  if (!setting.ai && contexts && Object.hasOwn(contexts, route)) {
    if (setting.search) contexts[route] = { searchEntries: contexts[route]?.searchEntries || [], aiContext: '' };
    else delete contexts[route];
  }
  if (!setting.search && !setting.ai) {
    delete contexts?.[route];
    searchIndex?.delete?.(route);
  }
  return true;
}
