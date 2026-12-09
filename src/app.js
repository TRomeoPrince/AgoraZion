import { CATEGORIES, STATUSES, IDEA_STAGES, DEFAULT_STATE, TOOL_CATEGORIES } from './data.js';
import { STORAGE_KEY, loadState, normalizeState, persistState, todayISO, uniqueId, isUnlocked, safeUrl } from './storage.js';
import { e, shortDate, niceDate, tag, status, external, emptyState, sectionTop } from './ui.js';
import { UniverseCanvas, SHARED_UNIVERSE_VIEW } from './universe.js';
import { renderConnectPage, loadConnectPage, handleConnectAction, finishConnectOAuth, updateConnectRepoSearch } from './connect.js';
import './workspace-bridge.js';
import { THEME_COLORS, isTheme } from './themes.js';
import { initEchoAI } from './echo-ai-ui.js';
import { initEchoAdminPanel } from './echo-admin.js';
import { ROUTE_LABELS, isRoute, galaxyWorkspaces } from './registry.js';
import { loadActivity, persistActivity, snapshotState, diffSnapshots, appendActivity, describeActivity, filterActivity, summarizeActivity } from './activity.js';
import { CONNECTION_SPACES, createConnection, loadConnections, persistConnections } from './relations.js';
import { sanitizeExternalEntries } from './search.js';
import { loadPrivacySettings, savePrivacySettings, setPrivacyPermission, sanitizeWorkspacePayload, workspaceRouteForFrame, buildAIContext, buildWorkspaceIntelligenceContext, applyWorkspacePrivacyRevocation, SHAREABLE_WORKSPACES } from './workspace-privacy.js';
import { createUnifiedBackup, validateUnifiedBackup, restoreUnifiedBackup } from './workspace-backup.js';
import { initCommandPalette } from './command-ui.js';
import { initNotifications } from './notifications-ui.js';
import { PRINCE_AI_ORIGIN, buildPrinceAIEmbedURL, isPrinceAIReadyMessage, postPrinceAITheme } from './princeai-bridge.js';

let state = loadState();
let canvas = null;
let universeFilter = 'all';
let universeSearch = '';
let selectedProject = null;
let installPrompt = null;
let toolSearch = '';
let toolFilter = 'all';
const main = document.querySelector('#main');
const dialog = document.querySelector('#editor-modal');
const modalRoot = document.querySelector('#modal-root');
const labels = ROUTE_LABELS;
const categoryOptions = (selected = 'creative') => Object.entries(CATEGORIES).map(([id,c])=>`<option value="${id}" ${selected===id?'selected':''}>${e(c.name)}</option>`).join('');
const statusOptions = (selected = 'Exploring') => STATUSES.map(s=>`<option ${selected===s?'selected':''}>${e(s)}</option>`).join('');
const stageOptions = (selected = 'spark') => IDEA_STAGES.map(s=>`<option value="${s.id}" ${selected===s.id?'selected':''}>${e(s.label)}</option>`).join('');
const toolCategoryOptions = (selected = 'Other') => TOOL_CATEGORIES.map(c=>`<option value="${e(c)}" ${selected===c?'selected':''}>${e(c)}</option>`).join('');
const dateNow = () => new Date();
const orbitColor = category => CATEGORIES[category]?.color || CATEGORIES.creative.color;
const INTERNAL_SPACES = [
  { id: 'continuum-space', name: 'CONTINUUM', category: 'Engineering', icon: '⌘', description: 'Engineering memory: repository history, architecture, decisions, time capsules and AI handovers.', route: 'engineering', sourceUrl: 'https://github.com/TRomeoPrince/CONTINUUM', editable: false },
  { id: 'little-universe-space', name: 'Little Universe', category: 'Personal', icon: '✧', description: 'A separate friendship constellation for gratitude, shared memories, letters and keepsakes.', route: 'little-universe', sourceUrl: 'https://github.com/TRomeoPrince/rand0', editable: false },
  { id: 'lumen-space', name: 'LUMEN · Keepsakes', category: 'Personal', icon: '✦', description: 'A personal memory garden for moments, ideas, victories, gratitude and future letters.', route: 'lumen', sourceUrl: 'https://github.com/TRomeoPrince/random4', editable: false },
  { id: 'prince-os-space', name: 'PRINCE OS', category: 'Productivity', icon: '✦', description: 'The Founder’s Command Center for projects, missions, manual finances, notes, AI Council briefs and your 2030 Time Capsule.', route: 'prince-os', sourceUrl: 'https://github.com/TRomeoPrince/Random1', editable: false },
  { id: 'prince-ai-space', name: 'PrinceAI / SENTINEL', category: 'AI & research', icon: '◈', description: 'Your local AI assistant and software-project intelligence workspace, sharing Agora Zion’s active appearance.', route: 'prince-ai', sourceUrl: 'https://github.com/TRomeoPrince/PrinceAI', editable: false },
];
const routeName = () => { const r = location.hash.replace(/^#\/?/, '').split('?')[0]; return isRoute(r) ? r : 'home'; };

let notifications = { refresh() {}, recordExport() {} };
let activityLog = [];
let activitySnapshot = null;
let activityWorkspaceFilter = 'all';
let activityRangeFilter = '30d';
let connections = loadConnections(localStorage);
const externalSearchIndex = new Map();
let privacySettings = loadPrivacySettings();
const workspaceContexts = Object.create(null);

function workspaceFrame(route) { return [...document.querySelectorAll('iframe[data-module], #engineering-frame')].find(frame => workspaceRouteForFrame(frame) === route); }
function openExternalWorkspaceRecord(route, entryId) {
 const frame=workspaceFrame(route);
 const prefix='external:'+route+':';
 if(!frame?.contentWindow||!frame.isConnected||typeof entryId!=='string'||!entryId.startsWith(prefix))return;
 const key=entryId.slice(prefix.length);
 if(!key||key.length>128)return;
 frame.contentWindow.postMessage({type:'agora:open-record',version:1,key},location.origin);
}
function sendWorkspacePermissions(frame) { const route = workspaceRouteForFrame(frame); if (!route || !frame?.contentWindow || !frame.isConnected) return; frame.contentWindow.postMessage({ type: 'agora:privacy-permissions', version: 1, permissions: privacySettings[route] || { search: false, ai: false } }, location.origin); }
function handleWorkspaceContextMessage(event, frame) { if (event.origin !== location.origin || !frame || frame.contentWindow !== event.source) return; const route = workspaceRouteForFrame(frame); if (!route) return; const clean = sanitizeWorkspacePayload(route, event.data, privacySettings); if (!clean) return; workspaceContexts[route] = clean; if (privacySettings[route].search) { const result = sanitizeExternalEntries(route, { type: 'agora:search-index', version: 1, entries: clean.searchEntries }); if (result.ok) externalSearchIndex.set(route, result.entries); } else externalSearchIndex.delete(route); }
function updateWorkspacePermission(route, capability, enabled) { privacySettings = setPrivacyPermission(privacySettings, route, capability, enabled); if (!savePrivacySettings(privacySettings)) { toast('Privacy settings could not be saved in this browser.', 'error'); privacySettings = loadPrivacySettings(); return; } applyWorkspacePrivacyRevocation(route, privacySettings, workspaceContexts, externalSearchIndex); const frame = workspaceFrame(route); if (frame) { sendWorkspacePermissions(frame); frame.contentWindow?.postMessage({ type: 'agora:context-refresh', version: 1 }, location.origin); } render(); }
function handleSearchIndexMessage(event) { const frame = [...document.querySelectorAll('iframe[data-module], #engineering-frame')].find(item => item.contentWindow === event.source); if (!frame || event.origin !== location.origin) return; const route = workspaceRouteForFrame(frame); if (!route || !privacySettings[route]?.search) return; const result = sanitizeExternalEntries(route, event.data); if (result.ok) externalSearchIndex.set(route, result.entries); }
function handleWorkspaceActivityMessage(event, frame) {
  if (event.origin !== location.origin || !frame || frame.contentWindow !== event.source) return;
  const route = workspaceRouteForFrame(frame);
  if (!route || !SHAREABLE_WORKSPACES.some(item => item.route === route)) return;
  if (event.data?.type !== 'agora:workspace-activity' || event.data.version !== 1 || event.data.action !== 'updated') return;
  const at = new Date().toISOString();
  activityLog = appendActivity(activityLog, [{ kind: 'workspace', action: 'updated', subject: labels[route], detail: '', workspace: route, at }]);
  persistActivity(localStorage, activityLog);
  notifications.refresh();
}
function trackActivity() {
  try {
    if (!activitySnapshot) { activitySnapshot = snapshotState(state); return; }
    const next = snapshotState(state);
    const events = diffSnapshots(activitySnapshot, next);
    activitySnapshot = next;
    if (!events.length) return;
    activityLog = appendActivity(activityLog, events);
    persistActivity(localStorage, activityLog);
    notifications.refresh();
  } catch { /* activity must never block saving */ }
}
function save() {
  if (!persistState(state)) toast('This browser could not save your changes. Export a backup to keep them.', 'error');
  trackActivity();
}
function saveProjectTransform(id, transform) {
  const project = state.projects.find(item => item.id === id);
  if (!project) return;
  Object.assign(project, transform);
  save();
}
function toast(message, type = '') {
  const area = document.querySelector('#toasts');
  const item = document.createElement('div');
  item.className = `toast ${type}`;
  item.textContent = message;
  area.append(item);
  setTimeout(() => item.remove(), 3900);
}
function theme() {
  const selected = state.profile.theme;
  document.documentElement.dataset.theme = selected;
  document.documentElement.dataset.reducedMotion = String(state.profile.reducedMotion);
  document.querySelector('#avatar-button').textContent = state.profile.name.slice(0, 1).toUpperCase() || 'E';
  const colors = THEME_COLORS;
  document.querySelector('meta[name="theme-color"]').content = colors[selected] || colors.light;
}
function echoThemeTokens() {
  const root = getComputedStyle(document.documentElement);
  const body = getComputedStyle(document.body);
  const value = name => root.getPropertyValue(name).trim();
  const computed = selector => {
    const node = document.querySelector(selector);
    return node ? getComputedStyle(node) : null;
  };
  const read = (style, property, fallback = '') => {
    const candidate = style?.[property];
    return typeof candidate === 'string' && candidate.trim() ? candidate.trim() : fallback;
  };
  const cardStyle = computed('.surface-card') || computed('#agora-theme-probe .surface-card');
  const buttonStyle = computed('.primary-btn') || computed('#agora-theme-probe .primary-btn');
  const inputStyle = computed('.input') || computed('#agora-theme-probe .input');
  const heroStyle = computed('.hero') || computed('#agora-theme-probe .hero');
  const heroAccentStyle = computed('.hero h2 em') || computed('#agora-theme-probe .hero h2 em');
  const heroMutedStyle = computed('.hero p') || computed('#agora-theme-probe .hero p');
  // Read the active Overview hero itself so CONTINUUM and Little Universe retain
  // their own selected hero treatment instead of inheriting a fixed palette.
  const hero = {
    background: read(heroStyle, 'backgroundImage', 'linear-gradient(120deg,#182134,#222e46 55%,#1b2944)'),
    text: read(heroStyle, 'color', '#ffffff'),
    brandGlow: value('--lime') || value('--accent'),
    heroMuted: read(heroMutedStyle, 'color', value('--muted')),
    heroAccent: read(heroAccentStyle, 'color', value('--lime') || value('--accent')),
  };
  const radius = value('--radius') || read(cardStyle, 'borderRadius', '18px');
  return {
    canvas: value('--canvas'),
    surface: value('--surface'),
    surfaceSoft: value('--surface-soft'),
    ink: value('--ink'),
    muted: value('--muted'),
    softInk: value('--soft-ink'),
    border: value('--border'),
    nav: value('--nav'),
    navActive: value('--nav-active'),
    accent: value('--accent'),
    accentHover: value('--accent-hover') || value('--accent'),
    accentSoft: value('--accent-soft') || value('--nav-active') || value('--surface-soft'),
    lime: value('--lime') || value('--accent'),
    shadow: value('--shadow'),
    fontBody: body.fontFamily || root.fontFamily,
    fontHeadline: value('--headline') || root.fontFamily,
    colorScheme: root.colorScheme === 'dark' ? 'dark' : 'light',
    radius,
    radiusCard: read(cardStyle, 'borderRadius', radius),
    radiusControl: read(buttonStyle, 'borderRadius', '10px'),
    radiusInput: read(inputStyle, 'borderRadius', '10px'),
    card: {
      background: read(cardStyle, 'backgroundColor', value('--surface')),
      border: read(cardStyle, 'borderColor', value('--border')),
      shadow: read(cardStyle, 'boxShadow', value('--shadow')),
      radius: read(cardStyle, 'borderRadius', radius),
    },
    button: {
      background: read(buttonStyle, 'backgroundColor', value('--dark')),
      color: read(buttonStyle, 'color', '#ffffff'),
      border: read(buttonStyle, 'borderColor', value('--dark')),
      radius: read(buttonStyle, 'borderRadius', '10px'),
    },
    input: {
      background: read(inputStyle, 'backgroundColor', value('--surface')),
      color: read(inputStyle, 'color', value('--ink')),
      border: read(inputStyle, 'borderColor', value('--border')),
      radius: read(inputStyle, 'borderRadius', '10px'),
    },
    spacing: { xs: '4px', sm: '8px', md: '12px', lg: '16px', xl: '24px' },
    hero,
  };
}
function retryPrinceAI() {
  const frame = main.querySelector('#prince-ai-frame');
  const fallback = main.querySelector('[data-princeai-offline]');
  if (!frame) return;
  if (fallback) fallback.hidden = false;
  frame.src = buildPrinceAIEmbedURL(location.origin) + '&retry=' + Date.now();
}
function syncEmbeddedTheme() {
  const frames = [...document.querySelectorAll('iframe[data-module], #engineering-frame')];
  frames.forEach(frame => {
    const send = () => {
      if (frame.dataset.module === 'prince-ai') {
        postPrinceAITheme(frame.contentWindow, state.profile.theme, echoThemeTokens());
      } else {
        frame.contentWindow?.postMessage({
          type: 'agora:theme',
          theme: state.profile.theme,
          tokens: echoThemeTokens(),
        }, location.origin);
      }
    };
    if (frame.dataset.themeSync !== 'true') {
      frame.addEventListener('load', send);
      frame.dataset.themeSync = 'true';
    }
    send();
  });
}
function destroyCanvas() { if (canvas) { canvas.destroy(); canvas = null; } }
function render() {
  destroyCanvas(); theme();
  const route = routeName();
  main.classList.toggle('princeai-immersive', route === 'prince-ai');
  main.classList.toggle('overview-immersive', route === 'home');
  document.querySelector('#page-label').textContent = labels[route];
  document.title = `${labels[route]} — Agora Zion`;
  document.querySelector('#today-date').textContent = niceDate();
  document.querySelectorAll('[data-nav]').forEach(node => {
    const isActive = node.dataset.nav === route;
    node.classList.toggle('active', isActive);
    if (isActive) node.setAttribute('aria-current', 'page'); else node.removeAttribute('aria-current');
  });
  const views = { home: renderHome, universe: renderUniverse, tools: renderToolbox, connect: renderConnectPage, engineering: renderEngineering, 'prince-os': renderPrinceOS, 'prince-ai': renderPrinceAI, 'little-universe': renderLittleUniverse, lumen: renderLumen, timeline: renderTimeline, lab: renderLab, vault: renderVault, settings: renderSettings };
  main.innerHTML = `<div class="view-enter">${views[route]()}</div>`;
  if (route === 'tools') updateToolDirectory();
  if (route === 'connect') loadConnectPage(main, toast);
  if (route === 'settings') initEchoAdminPanel(main);
  setupEmbeddedWorkspaceFrames();
  syncEmbeddedTheme();
  const node = main.querySelector('canvas');
  if (node && route === 'home') {
    const workspaces = galaxyWorkspaces();
    canvas = new UniverseCanvas(node, workspaces, {
      compact:true, solarSystem:true, reducedMotion:state.profile.reducedMotion,
      onSelect:id=>{ if(id==='universe')location.hash='#/universe';else if(workspaces.some(space=>space.id===id))location.hash='#/'+id; },
    });
  }
  if (node && route === 'universe') {
    canvas = new UniverseCanvas(node, filteredProjects(), { onSelect: openProject, onTransform: saveProjectTransform, reducedMotion: state.profile.reducedMotion });
    if (selectedProject && filteredProjects().some(project => project.id === selectedProject)) canvas.setSelected(selectedProject);
  }
  if (canvas) document.querySelectorAll('[data-action="universe-mode"]').forEach(button => {
    const active = button.dataset.mode === SHARED_UNIVERSE_VIEW.mode;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}
function embeddedWorkspaceShell({ route, eyebrow, title, description, frameTitle, src, standalone, sourceUrl, sourceLabel, frameId = route + '-frame', loading = 'lazy' }) {
  return `
    <section class="surface-card embedded-workspace-shell" data-workspace-shell="${e(route)}" data-frame-state="loading" aria-label="${e(title)} workspace">
      <header class="embedded-workspace-header">
        <div class="embedded-workspace-copy">
          <div class="eyebrow">${e(eyebrow)}</div>
          <h2>${e(title)}</h2>
          <p>${e(description)}</p>
        </div>
        <div class="embedded-workspace-tools">
          <span class="embedded-workspace-status" data-frame-status="${e(route)}" role="status" aria-live="polite"><span class="embedded-status-dot" aria-hidden="true"></span>Opening workspace…</span>
          <button class="outline-btn embedded-reload" type="button" data-action="reload-workspace" data-route="${e(route)}">Reload</button>
          <a class="outline-btn" href="${e(standalone)}" target="_blank" rel="noopener noreferrer">Open standalone ↗</a>
          <a class="text-link embedded-source-link" href="${e(sourceUrl)}" target="_blank" rel="noopener noreferrer">${e(sourceLabel)} ↗</a>
        </div>
      </header>
      <iframe id="${e(frameId)}" class="embedded-workspace-frame" data-workspace-frame data-module="${e(route)}" data-workspace-route="${e(route)}" title="${e(frameTitle)}" src="${e(src)}" loading="${e(loading)}" referrerpolicy="no-referrer"></iframe>
    </section>`;
}
function setupEmbeddedWorkspaceFrames() {
  document.querySelectorAll('iframe[data-workspace-frame]').forEach(frame => {
    if (frame.dataset.statusBound === 'true') return;
    frame.dataset.statusBound = 'true';
    const shell = frame.closest('[data-workspace-shell]');
    const status = shell?.querySelector('[data-frame-status]');
    const setState = (state, message) => {
      if (shell) shell.dataset.frameState = state;
      if (status) status.lastChild ? status.lastChild.textContent = message : status.textContent = message;
    };
    const armHandshakeTimeout = () => {
      if (frame.dataset.handshakeTimer) clearTimeout(Number(frame.dataset.handshakeTimer));
      const timer = setTimeout(() => {
        if (frame.dataset.workspaceReady !== 'true') {
          setState('error', 'Workspace did not respond. Try Reload or open standalone.');
        }
      }, 12000);
      frame.dataset.handshakeTimer = String(timer);
    };
    if (frame.dataset.workspaceReady === 'true') setState('ready', 'Workspace ready');
    else armHandshakeTimeout();
    frame.addEventListener('load', () => {
      if (frame.dataset.workspaceReady === 'true') {
        setState('ready', 'Workspace ready');
        return;
      }
      setState('loading', 'Page loaded; connecting to workspace…');
      armHandshakeTimeout();
    });
    frame.addEventListener('error', () => setState('error', 'Could not load this workspace. Try Reload or open standalone.'));
  });
}

function renderEngineering() {
  return `
    <div class="home-head">
      <div><div class="eyebrow">THE WORK BEHIND THE JOURNEY</div><h1>Your work deserves <em>continuity.</em></h1>
      <p>Technical memory for the projects you build — connected to your Agora Zion universe.</p></div>
      <div class="handwritten">keep building ↗</div>
    </div>
    ${embeddedWorkspaceShell({
      route: 'engineering',
      eyebrow: 'ENGINEERING MEMORY / CONTINUUM',
      title: 'Your projects, their history, and the why.',
      description: 'Repository activity, architecture, decisions, time capsules and portable AI handovers.',
      frameTitle: 'CONTINUUM engineering memory workspace',
      src: `continuum/index.html?embed=1&theme=${encodeURIComponent(state.profile.theme)}`,
      standalone: 'continuum/index.html',
      sourceUrl: 'https://github.com/TRomeoPrince/CONTINUUM',
      sourceLabel: 'Source',
      frameId: 'engineering-frame',
      loading: 'eager'
    })}`;
}
function renderPrinceAI() {
  const src = buildPrinceAIEmbedURL(location.origin);
  return `
    <section class="princeai-workspace-shell" aria-label="PrinceAI and SENTINEL workspace">
      <div class="princeai-offline" data-princeai-offline role="status" aria-live="polite">
        <div class="princeai-offline-card">
          <div class="eyebrow">LOCAL WORKSPACE</div>
          <h1>PrinceAI is waiting on this device.</h1>
          <p>Start the local service with <code>start_princeai.cmd</code>. Once it is running, PrinceAI and SENTINEL will open here and inherit the active Agora Zion appearance.</p>
          <div class="princeai-offline-actions">
            <button class="primary-btn" type="button" data-action="retry-prince-ai">Retry connection</button>
            <a class="outline-btn" href="${PRINCE_AI_ORIGIN}/" target="_blank" rel="noopener noreferrer">Open standalone ↗</a>
          </div>
          <small>Your chats, settings and project memory remain on this device.</small>
        </div>
      </div>
      <iframe id="prince-ai-frame" data-module="prince-ai" title="PrinceAI and SENTINEL workspace"
        src="${e(src)}" loading="eager" referrerpolicy="no-referrer"
        class="princeai-workspace-frame"></iframe>
    </section>`;
}
function renderLittleUniverse() {
  return `
    <div class="home-head">
      <div><div class="eyebrow">THE PEOPLE WHO MAKE LIFE BRIGHTER</div><h1>Keep the little things <em>close.</em></h1>
      <p>A dedicated constellation for friendship, gratitude, shared moments and words worth keeping.</p></div>
      <div class="handwritten">some people feel like home ↗</div>
    </div>
    ${embeddedWorkspaceShell({
      route: 'little-universe',
      eyebrow: 'AGORA ZION / LITTLE UNIVERSE',
      title: 'Your friendship, among the stars.',
      description: 'Make memories into stars, write a personal letter, and create a standalone keepsake to share.',
      frameTitle: 'Little Universe friendship keepsake',
      src: 'little-universe/index.html?embed=1',
      standalone: 'little-universe/index.html',
      sourceUrl: 'https://github.com/TRomeoPrince/rand0',
      sourceLabel: 'Source'
    })}`;
}
function renderLumen() {
  return `
    <div class="home-head">
      <div><div class="eyebrow">A PLACE FOR THE MOMENTS THAT MATTER</div><h1>Keep a little light <em>close.</em></h1>
      <p>Memories, ideas, victories and letters to your future self — held in one quiet corner of Echo.</p></div>
      <div class="handwritten">some things deserve to stay ↗</div>
    </div>
    ${embeddedWorkspaceShell({
      route: 'lumen',
      eyebrow: 'ECHO / LUMEN · MEMORY GARDEN',
      title: 'Your memories, among the stars.',
      description: 'Capture moments, revisit your constellation, write future letters, and keep portable backups. LUMEN keeps its own private archive inside Echo.',
      frameTitle: 'LUMEN memory and keepsake workspace',
      src: 'lumen/index.html?embed=1',
      standalone: 'lumen/index.html',
      sourceUrl: 'https://github.com/TRomeoPrince/random4',
      sourceLabel: 'Source archive'
    })}`;
}

function renderPrinceOS() {
  return `
    <div class="home-head">
      <div><div class="eyebrow">THE FOUNDER'S COMMAND CENTER</div><h1>Bring the work <em>into focus.</em></h1>
      <p>Projects, missions, finances, ideas and long-range plans — gathered in one independent workspace inside Echo.</p></div>
      <div class="handwritten">keep building ↗</div>
    </div>
    ${embeddedWorkspaceShell({
      route: 'prince-os',
      eyebrow: 'ECHO / PRINCE OS',
      title: 'Your work, your command center.',
      description: 'PRINCE OS keeps its own projects, missions, finance journal, notes, AI Council and 2030 Time Capsule.',
      frameTitle: 'PRINCE OS Founder Command Center workspace',
      src: 'prince-os/index.html?embed=1',
      standalone: 'prince-os/index.html',
      sourceUrl: 'https://github.com/TRomeoPrince/Random1',
      sourceLabel: 'Standalone source',
      frameId: 'prince-os-frame',
      loading: 'eager'
    })}`;
}

function toolCard(tool) {
  const statusText = tool.route ? 'INSIDE ECHO' : tool.launchUrl ? 'READY TO LAUNCH' : tool.publishUrl ? 'PUBLISH TO LAUNCH' : 'SOURCE LINK';
  const primary = tool.route
    ? `<a class="tool-action primary" href="#/${e(tool.route)}">Open workspace ↗</a>`
    : tool.launchUrl
      ? `<a class="tool-action primary" href="${e(tool.launchUrl)}" target="_blank" rel="noopener noreferrer">Launch ↗</a>`
      : tool.publishUrl
        ? `<a class="tool-action primary" href="${e(tool.publishUrl)}" target="_blank" rel="noopener noreferrer">Enable hosting ↗</a>`
        : `<a class="tool-action primary" href="${e(tool.sourceUrl)}" target="_blank" rel="noopener noreferrer">Open source ↗</a>`;
  const source = tool.sourceUrl && (tool.route || tool.launchUrl || tool.publishUrl)
    ? `<a class="tool-action" href="${e(tool.sourceUrl)}" target="_blank" rel="noopener noreferrer">Source ↗</a>` : '';
  const edit = tool.editable !== false
    ? `<button class="tool-action" type="button" data-action="edit-tool" data-id="${e(tool.id)}">Configure</button>` : '';
  const remove = !tool.builtIn && tool.editable !== false
    ? `<button class="tool-action subtle-danger" type="button" data-action="delete-tool" data-id="${e(tool.id)}">Remove</button>` : '';
  const search = `${tool.name} ${tool.category} ${tool.description}`.toLowerCase();
  return `<article class="tool-card" data-tool-card data-category="${e(tool.category)}" data-search="${e(search)}">
    <div class="tool-card-top"><span class="tool-icon" aria-hidden="true">${e(tool.icon || '✧')}</span><span class="tool-status">${statusText}</span></div>
    <div class="tool-card-copy"><span class="tool-category">${e(tool.category)}</span><h3>${e(tool.name)}</h3><p>${e(tool.description || 'A connected part of your digital workspace.')}</p></div>
    <div class="tool-card-actions">${primary}${source}${edit}${remove}</div>
    ${!tool.route && !tool.launchUrl && tool.publishUrl ? '<p class="tool-card-note">Glowkeep is linked here, but its standalone site still needs GitHub Pages enabled. After publishing, use Configure to add its app address.</p>' : ''}
  </article>`;
}
function projectToolCard(project) {
  const category = ({ platform: 'Productivity', ai: 'AI & research', tools: 'Productivity', learning: 'Learning', creative: 'Creative' })[project.category] || 'Other';
  const search = `${project.name} ${project.description} ${category} ${project.status}`.toLowerCase();
  return `<article class="tool-card project-tool-card" data-tool-card data-category="${e(category)}" data-search="${e(search)}">
    <div class="tool-card-top"><span class="tool-icon project-tool-icon" aria-hidden="true">${CATEGORIES[project.category]?.icon || '✧'}</span><span class="tool-status">${e(project.status)}</span></div>
    <div class="tool-card-copy"><span class="tool-category">${e(category)} · PROJECT</span><h3>${e(project.name)}</h3><p>${e(project.description || 'A project in your universe.')}</p></div>
    <div class="tool-card-actions"><a class="tool-action primary" href="${e(project.url)}" target="_blank" rel="noopener noreferrer">Open project link ↗</a></div>
  </article>`;
}
function renderToolbox() {
  const tools = [...INTERNAL_SPACES, ...state.tools];
  const projects = state.projects.filter(p => p.id !== 'echo' && p.url);
  const ready = tools.filter(t => t.route || t.launchUrl).length;
  const categories = ['all', ...TOOL_CATEGORIES];
  return `
    <section class="toolbox-hero">
      <div><div class="eyebrow">YOUR DIGITAL WORKSPACE</div><h1>Everything, <em>within reach.</em></h1>
        <p>One front door for your independent apps, tools, project links and the things you build next. Each workspace keeps its own identity and data.</p></div>
      <button class="primary-btn" type="button" data-action="new-tool">＋ &nbsp; Connect a tool</button>
    </section>
    <section class="toolbox-stats" aria-label="Workspace summary">
      <div><strong>${tools.length}</strong><span>connected spaces &amp; tools</span></div>
      <div><strong>${ready}</strong><span>ready inside or outside Echo</span></div>
      <div><strong>${projects.length}</strong><span>project links gathered</span></div>
    </section>
    <section class="toolbox-activity surface-card">
      <div class="heading-inline"><div><h2>Recently active</h2><small>A shared pulse from your Agora Zion workspaces.</small></div><a class="text-link" href="#/timeline">Open Time Machine ↗</a></div>
      <div class="toolbox-activity-list">${activityLog.slice(0,4).map(item=>`<a class="toolbox-activity-item" href="#/${e(item.workspace)}"><span class="toolbox-activity-mark" aria-hidden="true">✦</span><span><strong>${e(describeActivity(item))}</strong><small>${e(labels[item.workspace]||'Agora Zion')} · ${e(new Date(item.at).toLocaleString())}</small></span><span aria-hidden="true">↗</span></a>`).join('') || '<p class="muted">Your recent workspace activity will appear here.</p>'}</div>
    </section>
    <section class="workspace-connections surface-card">
      <div class="heading-inline"><div><h2>Connected work</h2><small>Link related work across spaces without copying private records.</small></div><span class="activity-count">${connections.length} links</span></div>
      <form id="connection-form" class="connection-form">
        <label class="field-label">Connection title<input class="input" name="title" maxlength="120" placeholder="e.g. TaskHarbor launch checklist" required></label>
        <label class="field-label">From<select class="input" name="from" required>${Object.entries(CONNECTION_SPACES).map(([id,label])=>`<option value="${e(id)}">${e(label)}</option>`).join('')}</select></label>
        <label class="field-label">Connect to<select class="input" name="to" required>${Object.entries(CONNECTION_SPACES).map(([id,label])=>`<option value="${e(id)}" ${id==='tools'?'selected':''}>${e(label)}</option>`).join('')}</select></label>
        <label class="field-label">Direct record link <span class="muted">(optional)</span><input class="input" name="url" type="url" maxlength="2048" placeholder="https://…"></label>
        <button class="primary-btn" type="submit">＋ Create connection</button>
      </form>
      <div class="connection-list">${connections.map(item=>`<article class="connection-item"><div><strong>${e(item.title)}</strong><small>${e(CONNECTION_SPACES[item.from])} <span aria-hidden="true">↔</span> ${e(CONNECTION_SPACES[item.to])}</small></div><div class="connection-actions"><a class="text-link" href="${e(item.url||('#/'+item.to))}" ${item.url?'target="_blank" rel="noopener noreferrer"':''}>Open ↗</a><button class="ghost-btn" type="button" data-action="delete-connection" data-id="${e(item.id)}" aria-label="Remove ${e(item.title)}">Remove</button></div></article>`).join('') || '<p class="muted">No connections yet. Add one to link related work across your spaces.</p>'}</div>
      <p class="connection-privacy">Only the title, workspace names and optional destination URL are stored here. Notes, letters, tasks and other workspace contents stay where they were created.</p>
    </section>
    <section class="connect-launch-card"><div><div class="eyebrow">ACCOUNT CONNECTIONS</div><h2>Bring your services closer.</h2><p>Connect GitHub and manage the accounts that belong to you.</p></div><a class="primary-btn" href="#/connect">Open Echo Connect ↗</a></section>
    <section class="toolbox-controls" aria-label="Find a tool">
      <label class="tool-search-wrap"><span aria-hidden="true">⌕</span><input id="tool-search" type="search" placeholder="Search tools, projects and repositories…" value="${e(toolSearch)}" autocomplete="off"></label>
      <div class="tool-filter-row" role="group" aria-label="Filter tools by category">
        ${categories.map(c => `<button type="button" class="pill-filter ${toolFilter===c?'active':''}" data-action="filter-tools" data-filter="${e(c)}" aria-pressed="${toolFilter===c?'true':'false'}">${c==='all'?'Everything':e(c)}</button>`).join('')}
      </div>
    </section>
    <section class="toolbox-section">
      <div class="heading-inline"><div><h2>Connected spaces</h2><small>Independent workspaces that open from Echo.</small></div></div>
      <div class="tool-grid">${INTERNAL_SPACES.map(toolCard).join('')}</div>
    </section>
    <section class="toolbox-section">
      <div class="heading-inline"><div><h2>Your tools</h2><small>External apps and services you have connected to this directory.</small></div></div>
      <div class="tool-grid">${state.tools.map(toolCard).join('') || emptyState('▦','No external tools yet','Connect an app, website, bot dashboard or repository to start your directory.')}</div>
    </section>
    <section class="toolbox-section">
      <div class="heading-inline"><div><h2>Projects &amp; repositories</h2><small>Your existing Echo projects, gathered here for quick access.</small></div><a class="text-link" href="#/universe">Edit your universe ↗</a></div>
      <div class="tool-grid">${projects.map(projectToolCard).join('') || emptyState('✧','No project links yet','Add a link to one of your projects in The universe.')}</div>
    </section>
    <p class="toolbox-footnote">Echo is the directory and launchpad. External apps still run independently; private account access and live data connections require their own secure integrations.</p>`;
}
function updateToolDirectory() {
  const query = toolSearch.trim().toLowerCase();
  document.querySelectorAll('[data-tool-card]').forEach(card => {
    const matchesText = !query || (card.dataset.search || '').includes(query);
    const matchesCategory = toolFilter === 'all' || card.dataset.category === toolFilter;
    card.hidden = !(matchesText && matchesCategory);
  });
  document.querySelectorAll('[data-action="filter-tools"]').forEach(button => {
    const active = button.dataset.filter === toolFilter;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}

function renderOrbitalGalaxy() {
  return `<section class="orbital-galaxy orbital-galaxy-3d" aria-label="Interactive three-dimensional Agora Zion solar system">
    <div class="galaxy-frame-header"><span>GALAXY NAVIGATION</span><span>· TAP A PLANET TO ENTER</span></div>
    <canvas class="galaxy-canvas" aria-label="Drag empty space to rotate and tilt the solar system. Scroll or pinch to zoom. Select a planet to open its workspace."></canvas>

    <div class="galaxy-drag-hint">Drag the galaxy to steer · Double-tap empty space to pause · Hold right to speed up / left to slow down · Scroll or pinch to fly in · Tap to enter</div>
    <div class="galaxy-caption" aria-hidden="true">AGORA ZION <span>·</span> YOUR WORKSPACES, IN ORBIT</div>
  </section>`;
}

function renderHome() {
  return `
    <section class="command-centre-home" aria-labelledby="command-centre-title">
      <header class="command-centre-hero">
        <div class="eyebrow">COMMAND CENTRE · OVERVIEW</div>
        <h1 id="command-centre-title">Where builders <em>gather.</em></h1>
        <p>Your local-first personal operating system for engineering notes, founder systems, ideas, and keepsakes.</p>
      </header>
      ${renderOrbitalGalaxy()}
      <section class="command-centre-status surface-card" aria-label="Local storage and backup">
        <div class="command-centre-storage"><span class="command-centre-status-dot" aria-hidden="true"></span><span>Active · Stored locally in browser</span></div>
        <div class="command-centre-quicklinks">
          <span class="command-centre-galaxy-hint">Select a planet to navigate your Agora Zion workspaces</span>
          <button class="command-centre-export" type="button" data-action="export">Export Backup <span aria-hidden="true">↓</span></button>
        </div>
      </section>
    </section>`;
}

function metric(title, count, foot, icon) {return `<article class="metric"><div class="metric-top"><span>${e(title)}</span><span aria-hidden="true">${icon}</span></div><div class="metric-number">${count}</div><div class="metric-foot">${e(foot)}</div></article>`;}
function projectCard(p) {return `<button type="button" class="project-card" data-action="project-detail" data-id="${e(p.id)}"><div class="project-card-top"><span class="project-orb" style="--orb:${orbitColor(p.category)}">${CATEGORIES[p.category]?.icon||'✧'}</span>${status(p.status)}</div><h3>${e(p.name)}</h3><p>${e(p.description)}</p><div class="card-tail"><strong>${e(CATEGORIES[p.category]?.name || 'Project')}</strong><span aria-hidden="true">↗</span></div></button>`;}
function filteredProjects() { return state.projects.filter(p=>(universeFilter==='all'||p.category===universeFilter)&&`${p.name} ${p.description}`.toLowerCase().includes(universeSearch.toLowerCase())); }
function rosterItem(p) {return `<button type="button" class="roster-item ${selectedProject===p.id?'is-selected':''}" data-action="project-detail" data-id="${e(p.id)}"><span class="roster-orb" style="--orb:${orbitColor(p.category)}">${CATEGORIES[p.category]?.icon||'✧'}</span><span><strong>${e(p.name)}</strong><small>${e(CATEGORIES[p.category]?.name||'Project')} · ${e(p.status)}</small></span><span class="roster-arrow" aria-hidden="true">↗</span></button>`;}
function renderUniverse() {
  const list = filteredProjects();
  const filters = [['all','All worlds'], ...Object.entries(CATEGORIES).map(([id,c]) => [id,c.name])]
    .map(([id,text]) => '<button class="pill-filter ' + (universeFilter===id?'active':'') + '" data-action="filter-universe" data-filter="' + id + '" aria-pressed="' + (universeFilter===id) + '">' + e(text) + '</button>')
    .join('');
  const roster = list.length ? list.map(rosterItem).join('') : emptyState('✧','No matches','Try a different search or category.');
  return '<div class="universe-top">' +
    sectionTop('THE UNIVERSE','Your ideas have <em style="font-style:normal;color:var(--accent)">gravity.</em>','Every project is a world. Together, they make a constellation that is completely yours.','<button class="primary-btn" data-action="new-project">＋ &nbsp; Add a project</button>') +
    '</div>' +
    '<div class="universe-controls"><div class="filter-row">' + filters + '</div>' +
    '<div class="search-box"><input class="input" id="universe-search" type="search" placeholder="Find a world..." value="' + e(universeSearch) + '" aria-label="Search projects"/></div></div>' +
    '<section class="universe-layout"><div class="star-field">' +
    '<span class="field-count" id="universe-count">' + list.length + ' WORLDS</span>' +
    '<canvas aria-label="Interactive 3D project galaxy. Drag planets to move them, drag empty space to turn the galaxy, scroll or pinch toward a planet to fly in, and tap a planet to open its project." role="application" tabindex="0"></canvas>' +
    '</div><div class="project-roster"><div class="roster-head"><h2>Your constellation</h2><p>Open any world to see its story.</p></div>' +
    '<div class="roster-scroll" id="roster-scroll">' + roster + '</div>' +
    '<div class="roster-footer">' + list.length + ' of ' + state.projects.length + ' worlds &nbsp; · &nbsp; Yours to shape</div></div></section>' +
    '<p class="universe-hint">✦ &nbsp; Scroll or pinch toward any planet to fly into its world · Tap to enter instantly · Drag planets to move them. Your constellation is yours to shape.</p>';
}
function updateUniverseSearch() {
  const list = filteredProjects();
  const scroll = document.querySelector('#roster-scroll');
  if(scroll) scroll.innerHTML = list.length ? list.map(rosterItem).join('') : emptyState('✧','No matches','Try a different search or category.');
  const count = document.querySelector('#universe-count');if(count) count.textContent = `${list.length} WORLDS`;
  const footer = document.querySelector('.roster-footer');if(footer) footer.textContent = `${list.length} of ${state.projects.length} worlds · Yours to shape`;
  canvas?.setProjects(list);
}
function sortDates(a,b){return b.date.localeCompare(a.date);}
function renderTimeline(){
  const milestones=[...state.milestones].sort(sortDates);
  const summary=summarizeActivity(activityLog);
  const activity=filterActivity(activityLog,{workspace:activityWorkspaceFilter,range:activityRangeFilter}).slice(0,30);
  const workspaceOptions=[['all','All workspaces'],...SHAREABLE_WORKSPACES.map(item=>[item.route,item.label])];
  const activityMarkup=activity.length
   ? activity.map(item=>`<article class="global-activity-item"><span class="global-activity-dot" aria-hidden="true"></span><div><strong>${e(describeActivity(item))}</strong><small>${e(labels[item.workspace]||'Agora Zion')} · ${e(new Date(item.at).toLocaleString())}</small></div><a href="#/${e(item.workspace)}" aria-label="Open ${e(labels[item.workspace]||'workspace')}">↗</a></article>`).join('')
   : '<p class="muted">No activity matches these filters. Try another workspace or time range.</p>';
  const workspaceStats=workspaceOptions.slice(1).map(([route,label])=>{const item=summary.byWorkspace[route];return `<button type="button" class="activity-workspace-stat${activityWorkspaceFilter===route?' is-selected':''}" data-activity-workspace="${e(route)}"><strong>${item?.count||0}</strong><span>${e(label)}</span><small>${item?.latest?'Last active '+e(new Date(item.latest).toLocaleDateString()):'No activity yet'}</small></button>`;}).join('');
  return `${sectionTop('THE TIME MACHINE','The story so far.','Not just the finished things. The beginnings, lessons, breakthroughs and brave attempts.',`<button class="primary-btn" data-action="new-milestone">＋ &nbsp; Capture a moment</button>`)}<section class="timeline-body">${milestones.map(m=>`<article class="timeline-item"><time class="timeline-date">${e(shortDate(m.date))}</time><div class="timeline-center" style="--marker:${orbitColor(m.category)}"><span></span></div><div class="timeline-card">${tag(m.category)}<h3>${e(m.title)}</h3><p>${e(m.description)}</p><div class="timeline-actions">${m.projectId&&state.projects.find(p=>p.id===m.projectId)?`<button class="ghost-btn" type="button" data-action="project-detail" data-id="${e(m.projectId)}">↗ See linked project</button>`:'<span></span>'}<span class="mini-actions"><button class="ghost-btn" data-action="edit-milestone" data-id="${e(m.id)}" aria-label="Edit ${e(m.title)}">Edit</button></span></div></div></article>`).join('')||emptyState('◷','Every story begins somewhere','Save your first milestone — even a small one counts.')}</section><section class="global-activity-feed surface-card"><div class="heading-inline"><div><h2>Across Agora Zion</h2><small>${summary.total} recorded changes · activity stays local to this browser.</small></div><span class="activity-count">${activity.length} shown</span></div><div class="activity-workspace-stats">${workspaceStats}</div><div class="activity-filter-row"><label>Workspace <select id="activity-workspace-filter">${workspaceOptions.map(([value,label])=>`<option value="${e(value)}" ${activityWorkspaceFilter===value?'selected':''}>${e(label)}</option>`).join('')}</select></label><label>Period <select id="activity-range-filter"><option value="7d" ${activityRangeFilter==='7d'?'selected':''}>Last 7 days</option><option value="30d" ${activityRangeFilter==='30d'?'selected':''}>Last 30 days</option><option value="all" ${activityRangeFilter==='all'?'selected':''}>All recorded</option></select></label></div><div class="global-activity-list">${activityMarkup}</div></section>`;
 }
 function renderLab() {
  return `${sectionTop('THE IDEA LABORATORY','Where “what if” lives.','Every extraordinary thing begins as a thought somebody decided to take seriously.',`<button class="primary-btn" data-action="new-idea">＋ &nbsp; Catch an idea</button>`)}<p class="lab-stats">${state.ideas.length} ideas collected &nbsp;·&nbsp; ${state.ideas.filter(i=>i.stage==='building').length} in motion &nbsp;·&nbsp; ${state.ideas.filter(i=>i.stage==='shipped').length} made real</p><section class="kanban" aria-label="Idea stages">${IDEA_STAGES.map(stage=>{const items=state.ideas.filter(i=>i.stage===stage.id);return `<div class="kanban-column"><div class="kanban-column-head"><span class="stage-icon">${stage.glyph}</span><div><h2>${e(stage.label)}</h2><p>${e(stage.blurb)}</p></div><span class="stage-count">${items.length}</span></div>${items.map(ideaCard).join('')||`<p class="empty-column">A little room for a new beginning.</p>`}<button class="add-dashed" data-action="new-idea" data-stage="${stage.id}">＋ &nbsp; Add an idea</button></div>`}).join('')}</section>`;
}
function ideaCard(i) {return `<article class="idea-card"><span class="idea-tag">${e(i.tag||'Uncategorized')}</span><h3>${e(i.title)}</h3><p>${e(i.description)}</p><div class="idea-card-foot"><span>${e(i.source||'From you')}</span><span class="idea-actions">${i.stage==='shipped'?'':`<button class="ghost-btn" data-action="promote-idea" data-id="${e(i.id)}">Make it a project</button>`}<button class="ghost-btn" data-action="edit-idea" data-id="${e(i.id)}">Open ↗</button></span></div></article>`;}
function promoteIdea(id) {
 const idea=state.ideas.find(x=>x.id===id);if(!idea)return;
 projectEditor(null,{name:idea.title.slice(0,100),description:(idea.description||'').slice(0,2000),status:'Exploring'},idea.id);
}
function renderVault() {
  const letters=[...state.letters].sort((a,b)=>b.date.localeCompare(a.date));
  return `${sectionTop('THE LEGACY VAULT','Words that outlast today.','Letters to your future self, private reflections, and a few things you never want to forget.',`<button class="primary-btn" data-action="new-letter">＋ &nbsp; Write a letter</button>`)}<div class="vault-hero"><div><div class="eyebrow">YOUR OWN TIME CAPSULE</div><h2>One day, you'll be glad you wrote it down.</h2><p>Write something for the person you'll be next month, next year, or in another chapter. Future-dated letters stay concealed in this app until their opening day.</p></div><div class="vault-art" aria-hidden="true"><span class="vault-orbit"></span><span class="vault-envelope">✉</span><span class="vault-star">✧</span></div></div><div class="heading-inline"><h2>In your keeping</h2><small>${letters.length} ${letters.length===1?'letter':'letters'}</small></div><section class="vault-grid">${letters.map(l=>{const unlocked=isUnlocked(l);return `<button type="button" class="letter-card" data-action="read-letter" data-id="${e(l.id)}"><span class="letter-icon">${unlocked?'✉':'♙'}</span><h3>${e(l.title)}</h3><p>${unlocked?e((l.from||'From you')+' · '+shortDate(l.date)):'A message waiting for '+e(shortDate(l.unlockAt))}</p><span class="letter-meta">${unlocked?'✧ &nbsp; READY TO READ':'◷ &nbsp; SEALED UNTIL '+e(shortDate(l.unlockAt).toUpperCase())} <span aria-hidden="true">↗</span></span></button>`}).join('')||emptyState('✉','A letter is a beginning','Write something you would love to rediscover later.')}</section><div class="privacy-note"><span aria-hidden="true">ⓘ</span><span><strong>Privacy matters.</strong> Letters are stored only in this browser, not sent to us. They are not encrypted: anyone with access to this browser profile can potentially read local data. Use Export backup to preserve them before clearing your browser or switching devices.</span></div>`;
}
function gitRepo(r) {return `<div class="github-repo"><div><strong>${e(r.name)}</strong><p>${e(r.description||'Public repository')}</p></div>${r.url?external(r.url,'View ↗'):''}</div>`;}
function renderSettings() {
 const git = state.github;
 const privacyRows = SHAREABLE_WORKSPACES.map(({route,label}) => { const p=privacySettings[route]||{search:false,ai:false}; return '<div class="privacy-permission-row"><div><strong>'+e(label)+'</strong><small>Independent local workspace</small></div><label><input type="checkbox" data-privacy-workspace="'+e(route)+'" data-privacy-capability="search" role="switch" '+(p.search?'checked':'')+'> Publish to search</label><label><input type="checkbox" data-privacy-workspace="'+e(route)+'" data-privacy-capability="ai" role="switch" '+(p.ai?'checked':'')+'> Allow ECHO AI</label></div>'; }).join('');
 return `${sectionTop('MAKE IT YOURS','Make Agora Zion yours.','One place to shape your experience and protect your work. Change the details, keep the memories.')}
 <div class="settings-grid"><section class="surface-card settings-card"><h2>Your identity</h2><p>This is your space. Name it the way you want it to feel.</p><form id="profile-form" class="form-stack"><label class="field-label">What should Agora Zion call you?<input class="input" name="name" maxlength="60" value="${e(state.profile.name)}" required></label><label class="field-label">Public GitHub username<input class="input" name="github" maxlength="39" pattern="[A-Za-z0-9-]+" value="${e(state.profile.github)}" required></label><button class="primary-btn" type="submit">Save preferences ↗</button></form></section>
 <section class="surface-card settings-card theme-settings-card"><h2>Choose your appearance</h2><p>One appearance system across Agora Zion. Choose the original palette, CONTINUUM’s editorial look, or Little Universe’s starry warmth.</p>
 <div class="theme-grid">
  <button type="button" class="theme-choice ${state.profile.theme==='light'?'is-selected':''}" data-action="set-theme" data-theme="light" aria-pressed="${state.profile.theme==='light'}"><span class="theme-preview theme-preview-echo-light"><i></i><i></i><i></i></span><span class="theme-choice-copy"><strong>Agora Light</strong><small>The original Agora Zion palette</small></span>${state.profile.theme==='light'?'<span class="theme-choice-check">✓</span>':''}</button>
  <button type="button" class="theme-choice ${state.profile.theme==='dark'?'is-selected':''}" data-action="set-theme" data-theme="dark" aria-pressed="${state.profile.theme==='dark'}"><span class="theme-preview theme-preview-echo-dark"><i></i><i></i><i></i></span><span class="theme-choice-copy"><strong>Agora Night</strong><small>The original Agora Zion night palette</small></span>${state.profile.theme==='dark'?'<span class="theme-choice-check">✓</span>':''}</button>
  <button type="button" class="theme-choice ${state.profile.theme==='cosmic'?'is-selected':''}" data-action="set-theme" data-theme="cosmic" aria-pressed="${state.profile.theme==='cosmic'}"><span class="theme-preview theme-preview-cosmic"><i></i><i></i><i></i></span><span class="theme-choice-copy"><strong>Agora Cosmic</strong><small>Deep navy, glass surfaces and signature gold</small></span>${state.profile.theme==='cosmic'?'<span class="theme-choice-check">✓</span>':''}</button>
  <button type="button" class="theme-choice ${state.profile.theme==='continuum-light'?'is-selected':''}" data-action="set-theme" data-theme="continuum-light" aria-pressed="${state.profile.theme==='continuum-light'}"><span class="theme-preview theme-preview-continuum-light"><i></i><i></i><i></i></span><span class="theme-choice-copy"><strong>CONTINUUM Light</strong><small>Soft green editorial palette</small></span>${state.profile.theme==='continuum-light'?'<span class="theme-choice-check">✓</span>':''}</button>
  <button type="button" class="theme-choice ${state.profile.theme==='continuum-dark'?'is-selected':''}" data-action="set-theme" data-theme="continuum-dark" aria-pressed="${state.profile.theme==='continuum-dark'}"><span class="theme-preview theme-preview-continuum-dark"><i></i><i></i><i></i></span><span class="theme-choice-copy"><strong>CONTINUUM Dark</strong><small>Deep forest appearance</small></span>${state.profile.theme==='continuum-dark'?'<span class="theme-choice-check">✓</span>':''}</button>
  <button type="button" class="theme-choice ${state.profile.theme==='little-universe-light'?'is-selected':''}" data-action="set-theme" data-theme="little-universe-light" aria-pressed="${state.profile.theme==='little-universe-light'}"><span class="theme-preview theme-preview-little-universe-light"><i></i><i></i><i></i></span><span class="theme-choice-copy"><strong>Little Universe Daylight</strong><small>Warm cream, navy ink and antique gold</small></span>${state.profile.theme==='little-universe-light'?'<span class="theme-choice-check">✓</span>':''}</button>
  <button type="button" class="theme-choice ${state.profile.theme==='little-universe-dark'?'is-selected':''}" data-action="set-theme" data-theme="little-universe-dark" aria-pressed="${state.profile.theme==='little-universe-dark'}"><span class="theme-preview theme-preview-little-universe-dark"><i></i><i></i><i></i></span><span class="theme-choice-copy"><strong>Little Universe Midnight</strong><small>Deep navy, soft parchment and starlight gold</small></span>${state.profile.theme==='little-universe-dark'?'<span class="theme-choice-check">✓</span>':''}</button>
 </div>
 <div class="setting-option"><span><strong>Reduce motion</strong><small>Quieter transitions and a still constellation</small></span><input id="motion-toggle" class="toggle" type="checkbox" role="switch" aria-label="Reduce motion" ${state.profile.reducedMotion?'checked':''}></div>
 <div class="setting-option"><span><strong>Install this app</strong><small>Works offline after your first visit</small></span><button class="outline-btn" data-action="install-app" id="install-btn">Install ↗</button></div>
 </section>
 <section class="surface-card settings-card"><h2>Take your world with you</h2><p>Your Agora Zion data is yours. Export one archive containing the shell, CONTINUUM, PRINCE OS, LUMEN and Little Universe.</p><div class="settings-actions"><button type="button" class="primary-btn" data-action="export">↓ &nbsp; Export all workspaces</button><button type="button" class="outline-btn" data-action="import">↑ &nbsp; Restore backup</button></div><p class="settings-note">Unified JSON backup preserves each workspace's native storage format. Sign-in sessions and credentials are excluded. Keep the file somewhere private.</p><div class="thin-line"></div><button class="danger-btn" data-action="reset">Reset this device's data</button><input type="file" id="import-input" accept=".json,application/json" hidden></section>
 <section class="surface-card settings-card privacy-settings-card"><h2>Workspace privacy &amp; sharing</h2><p>Each workspace stays private by default. Search shares titles and short labels; ECHO AI shares selected workspace content with Groq only when you send a private AI message.</p><div class="privacy-permission-list">${privacyRows}</div><p class="settings-note">Both permissions start OFF. Disabling a permission removes that workspace's shared context from the shell. Content sent to ECHO AI is processed by Groq; local browser storage is not encryption.</p></section>
 <section class="surface-card settings-card echo-admin-panel" id="echo-admin-panel"><div class="echo-admin-heading"><div><div class="eyebrow">FOUNDER / OPERATIONS</div><h2>ECHO AI Operations</h2><p>Staging gateway analytics, model routing and daily token budgets.</p></div><div class="echo-admin-controls"><select data-admin-period aria-label="Analytics period" hidden><option value="7">7 days</option><option value="30" selected>30 days</option></select><button class="outline-btn" type="button" data-admin-refresh hidden>↻ Refresh</button></div></div><p class="echo-admin-status" data-admin-status role="status">Checking administrator access…</p><div data-admin-body></div></section>
 <section class="surface-card settings-card"><h2>What Echo can and can't do</h2><p>Designed to be useful without subscriptions, API keys, or a server.</p><div class="setting-option"><span><strong>Offline &amp; portable</strong><small>Core features work offline; the first visit requires internet to load.</small></span><span class="status-pill">✓</span></div><div class="setting-option"><span><strong>Local-only personal data</strong><small>Changes save to this browser. Nothing is automatically synchronized.</small></span><span class="status-pill">✓</span></div><div class="setting-option"><span><strong>Public GitHub overview</strong><small>Optional, read-only; uses the public GitHub API online.</small></span><span class="status-pill">✓</span></div><div class="setting-option"><span><strong>Private cloud sync</strong><small>Not included. Your exports are your migration path.</small></span><span class="muted" style="font-size:11px">—</span></div></section>
 <section class="surface-card settings-card github-card"><div class="github-sync-top"><div><h2>Public GitHub pulse</h2><p>Optional insight into repositories that are already public.</p></div><button class="outline-btn" data-action="sync-github">↻ &nbsp; Sync public data</button></div><div class="github-metrics"><div class="github-metric"><strong>${git.repoCount??'—'}</strong><small>Public repositories</small></div><div class="github-metric"><strong>${git.recent.length}</strong><small>Recent repositories shown</small></div></div>${git.checkedAt?`<p class="hint">Last synced ${e(shortDate(git.checkedAt.slice(0,10)))}. Activity data is a snapshot, not live streaming.</p>`:`<p class="hint">No sync yet. A connection is never required to use Echo.</p>`}<div>${git.recent.map(gitRepo).join('')}</div></section></div><p class="settings-footnote">Made for a lifetime, not a billing cycle. This is your space, and you decide where it goes next. · Project Echo · December 2026</p>`;
}

function openModal(title, subtitle, inner, footer = '') {
 modalRoot.innerHTML = `<div class="modal-inner"><div class="modal-head"><div><h2 id="modal-title">${e(title)}</h2>${subtitle?`<p>${e(subtitle)}</p>`:''}</div><button class="close-button" type="button" data-action="close-modal" aria-label="Close dialog">×</button></div>${inner}${footer}</div>`;
 if(!dialog.open)dialog.showModal();
}
function toolEditor(id = null) {
  const item = state.tools.find(t => t.id === id);
  const inner = `<form id="tool-form" class="form-stack">
    <input type="hidden" name="id" value="${e(item?.id || '')}">
    <label class="field-label">Tool or app name<input class="input" name="name" maxlength="100" value="${e(item?.name || '')}" placeholder="e.g. Glowkeep, Notion, TradingView" required></label>
    <label class="field-label">Category<select class="input" name="category">${toolCategoryOptions(item?.category || 'Other')}</select></label>
    <label class="field-label">Small icon or symbol<input class="input" name="icon" maxlength="8" value="${e(item?.icon || '✧')}" placeholder="✧"></label>
    <label class="field-label">What is it for?<textarea class="input" name="description" maxlength="1200" rows="3" placeholder="A short description of what this tool helps you do.">${e(item?.description || '')}</textarea></label>
    <label class="field-label">Launch URL <input class="input" type="url" name="launchUrl" value="${e(item?.launchUrl || '')}" placeholder="https://your-app.example"></label>
    <p class="hint">The launch address should be a full http:// or https:// URL. For Glowkeep, publish the random3 repository with GitHub Pages first, then enter https://tromeoprince.github.io/random3/ here.</p>
    <label class="field-label">Source / repository URL <input class="input" type="url" name="sourceUrl" value="${e(item?.sourceUrl || '')}" placeholder="https://github.com/you/project"></label>
    <div class="tool-form-actions"><button class="outline-btn" type="button" data-action="close-modal">Cancel</button><button class="primary-btn" type="submit">Save tool ↗</button></div>
  </form>`;
  openModal(item ? 'Configure this tool' : 'Connect a tool', 'Add an app, website, bot, dashboard or repository to your personal directory.', inner);
}
function closeModal(){ if(dialog.open)dialog.close(); modalRoot.innerHTML=''; }
function openProject(id) {
 const p=state.projects.find(x=>x.id===id);if(!p)return;selectedProject=id;canvas?.setSelected(id);
 const canAdjustDepth = !!canvas?.nodes.some(node => node.id === id);
 document.querySelectorAll('[data-action="universe-depth"]').forEach(button => { button.disabled = !canAdjustDepth; });
 openModal(p.name, 'A world in your universe', `<div class="detail-meta">${tag(p.category)}${status(p.status)}<span class="muted" style="font-size:10px">Since ${e(p.year)}</span></div><p class="detail-desc">${e(p.description||'A new world, ready for its story.')}</p><div class="detail-actions">${p.url?external(p.url,'Visit project'):''}<button class="outline-btn" data-action="edit-project" data-id="${e(p.id)}">Edit this world</button></div>`);
}
function projectEditor(id = null, prefill = null, promoteIdeaId = '') {
 const p=state.projects.find(x=>x.id===id)||prefill||{};
 openModal(id?'Edit your project':'A new world',id?'Change the details of this world.':(promoteIdeaId?'This idea is ready to become a real project.':'Every project begins with a name.'),`<form id="project-form" class="form-stack"><input type="hidden" name="id" value="${e(id||'')}"><input type="hidden" name="promoteIdea" value="${e(promoteIdeaId)}"><label class="field-label">Project name<input class="input" name="name" maxlength="100" value="${e(p.name||'')}" placeholder="Your brilliant idea" required autofocus></label><label class="field-label">What is it about?<textarea class="input" name="description" maxlength="2000" placeholder="What does this project hope to become?">${e(p.description||'')}</textarea></label><div class="two-fields"><label class="field-label">Category<select class="input" name="category">${categoryOptions(p.category||'creative')}</select></label><label class="field-label">Current phase<select class="input" name="status">${statusOptions(p.status||'Exploring')}</select></label></div><label class="field-label">Project link (optional)<input class="input" name="url" type="url" placeholder="https://" value="${e(p.url||'')}"></label><label class="field-label">Year begun<input class="input" name="year" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" value="${e(p.year||String(new Date().getFullYear()))}" required></label><label style="display:flex;gap:10px;align-items:center;font-size:12px;color:var(--soft-ink)"><input name="featured" type="checkbox" ${p.featured?'checked':''}> Feature on my overview</label><div class="modal-actions">${id?`<button class="danger-btn" type="button" data-action="delete-project" data-id="${e(id)}">Delete</button>`:''}<button class="outline-btn" type="button" data-action="close-modal">Cancel</button><button class="primary-btn" type="submit">${id?'Save changes':'Add to universe'} ↗</button></div></form>`);
}
function milestoneEditor(id=null){
 const m=state.milestones.find(x=>x.id===id)||{};
 openModal(id?'Edit this moment':'Capture a moment', 'A little piece of your story, preserved.', `<form id="milestone-form" class="form-stack"><input type="hidden" name="id" value="${e(id||'')}"><label class="field-label">The moment<input class="input" name="title" required maxlength="150" value="${e(m.title||'')}" placeholder="What happened?"></label><div class="two-fields"><label class="field-label">Date<input class="input" name="date" type="date" value="${e(m.date?.length===10?m.date:todayISO())}" required></label><label class="field-label">Category<select class="input" name="category">${categoryOptions(m.category||'creative')}</select></label></div><label class="field-label">Why it matters<textarea class="input" name="description" maxlength="3000" placeholder="The story, in your own words">${e(m.description||'')}</textarea></label><label class="field-label">Linked project (optional)<select class="input" name="projectId"><option value="">None</option>${state.projects.map(p=>`<option value="${e(p.id)}" ${p.id===m.projectId?'selected':''}>${e(p.name)}</option>`).join('')}</select></label><div class="modal-actions">${id?`<button type="button" class="danger-btn" data-action="delete-milestone" data-id="${e(id)}">Delete</button>`:''}<button class="outline-btn" type="button" data-action="close-modal">Cancel</button><button class="primary-btn" type="submit">Save the moment ↗</button></div></form>`);
}
function ideaEditor(id=null, stage='spark'){
 const i=state.ideas.find(x=>x.id===id)||{};
 openModal(id?'Shape this idea':'Catch a spark','No idea is too small to write down.',`<form id="idea-form" class="form-stack"><input type="hidden" name="id" value="${e(id||'')}"><label class="field-label">The idea<input class="input" name="title" required maxlength="150" value="${e(i.title||'')}" placeholder="What if we...?"></label><label class="field-label">The thinking behind it<textarea class="input" name="description" maxlength="3000" placeholder="Keep the thought alive.">${e(i.description||'')}</textarea></label><div class="two-fields"><label class="field-label">Stage<select class="input" name="stage">${stageOptions(i.stage||stage)}</select></label><label class="field-label">Tag<input class="input" name="tag" maxlength="60" value="${e(i.tag||'')}" placeholder="e.g. Side project"></label></div><div class="modal-actions">${id?`<button type="button" class="danger-btn" data-action="delete-idea" data-id="${e(id)}">Delete</button>`:''}<button class="outline-btn" type="button" data-action="close-modal">Cancel</button><button class="primary-btn" type="submit">${id?'Save idea':'Keep this spark'} ↗</button></div></form>`);
}
function letterEditor(id=null) {
 const l=state.letters.find(x=>x.id===id)||{};
 if(id && !isUnlocked(l)){toast('This letter stays sealed until its opening day.','error');return;}
 openModal(id?'Edit your letter':'Write to your future self','A message you can carry into another chapter.',`<form id="letter-form" class="form-stack"><input type="hidden" name="id" value="${e(id||'')}"><label class="field-label">Title<input class="input" name="title" maxlength="150" required value="${e(l.title||'')}" placeholder="Dear future me..."></label><label class="field-label">Open this letter on<input class="input" name="unlockAt" type="date" value="${e(l.unlockAt||todayISO())}" required></label><label class="field-label">Your letter<textarea class="input" name="text" required maxlength="12000" style="min-height:200px" placeholder="Dear future me,\n\nI hope you remember...">${e(l.text||'')}</textarea></label><div class="modal-actions">${id?`<button class="danger-btn" type="button" data-action="delete-letter" data-id="${e(id)}">Delete</button>`:''}<button class="outline-btn" type="button" data-action="close-modal">Cancel</button><button class="primary-btn" type="submit">Seal the letter ↗</button></div></form>`);
}
function openLetter(id) {
 const l=state.letters.find(x=>x.id===id);if(!l)return;
 if(!isUnlocked(l)) { openModal('Not quite yet',`This letter opens ${shortDate(l.unlockAt)}.`,`<div class="locked-message">✉<h3>Some words are worth waiting for.</h3><p>This letter is waiting for its opening day.</p></div>`);return; }
 openModal(l.title,`${l.from||'From you'} · ${shortDate(l.date)}`,`<div class="letter-reading"><div class="letter-reading-header">AN ECHO FROM ${e(shortDate(l.date))}</div><div class="letter-reading-body">${e(l.text)}</div>${l.createdBy!=='echo'?`<div class="detail-actions"><button class="outline-btn" data-action="edit-letter" data-id="${e(l.id)}">Edit my letter</button></div>`:''}</div>`);
}
function formData(form) {return Object.fromEntries(new FormData(form).entries());}
function handleSubmit(event) {
 const form=event.target;
 // Read the attribute, not the property: editor forms contain <input name="id">, and browsers then expose that input as form.id, shadowing the form's real id.
 const formId=typeof form.getAttribute==='function'?form.getAttribute('id'):form.id;
 if(!formId)return;event.preventDefault();const d=formData(form);
 if(formId==='connection-form'){
   try {
     const item=createConnection({title:d.title,from:d.from,to:d.to,url:d.url});
     connections=[item,...connections];
     if(!persistConnections(localStorage,connections)){connections=loadConnections(localStorage);throw new Error('This browser could not save the connection.');}
     render();toast('Workspace connection created.');
   } catch(error) { toast(error.message||'Could not create this connection.','error'); }
   return;
 }
 if(formId==='intention-form'){const text=(d.intention||'').trim();if(!text)return;state.intentions[todayISO()]=text;save();render();toast('Your next step is saved. You’ve got this.');return;}
 if(formId==='profile-form'){state.profile.name=d.name.trim();state.profile.github=d.github.trim();save();render();toast('This space feels a little more like you.');return;}
 if(formId==='tool-form'){
   const name=d.name?.trim(), launchRaw=d.launchUrl?.trim()||'', sourceRaw=d.sourceUrl?.trim()||'';
   const launchUrl=safeUrl(launchRaw), sourceUrl=safeUrl(sourceRaw);
   if(!name){toast('Give this tool a name first.','error');return;}
   if((launchRaw&&!launchUrl)||(sourceRaw&&!sourceUrl)){toast('Use full http:// or https:// addresses for links.','error');return;}
   if(!launchUrl&&!sourceUrl){toast('Add a launch URL or a source/repository URL.','error');return;}
   const current=state.tools.find(t=>t.id===d.id);
   const item={id:d.id||uniqueId(),name,description:d.description||'',category:TOOL_CATEGORIES.includes(d.category)?d.category:'Other',icon:(d.icon||'✧').trim().slice(0,8)||'✧',launchUrl,sourceUrl,publishUrl:current?.publishUrl||'',builtIn:!!current?.builtIn};
   state.tools=current?state.tools.map(t=>t.id===current.id?item:t):[...state.tools,item];
   save();closeModal();render();toast(current?'Tool connection updated.':'Your tool has been added to Echo.');return;
 }
 if(formId==='project-form'){
   const name=d.name?.trim(), year=d.year;if(!name||!/^[0-9]{4}$/.test(year))return;
   const url=d.url?.trim()||'';if(url && !safeUrl(url)){toast('Please use a full http:// or https:// link.','error');return;}
   const existing=state.projects.find(p=>p.id===d.id);
   const item={...(existing||{}),id:d.id||uniqueId(),name,description:d.description||'',category:d.category,status:d.status,url:safeUrl(url),year,featured:d.featured==='on'};
   state.projects=d.id?state.projects.map(p=>p.id===d.id?item:p):[...state.projects,item];
   const promoted=!d.id&&d.promoteIdea?state.ideas.find(i=>i.id===d.promoteIdea&&i.stage==='spark'):null;
   if(promoted)state.ideas=state.ideas.map(i=>i.id===promoted.id?{...i,stage:'building'}:i);
   save();closeModal();render();toast(d.id?'Project updated.':promoted?'Your idea is now a project, and in motion.':'A new star joined your universe.');return;
 }
 if(formId==='milestone-form'){
   const item={id:d.id||uniqueId(),title:d.title.trim(),date:d.date,description:d.description||'',category:d.category,projectId:d.projectId||'',createdBy:'you'};
   state.milestones=d.id?state.milestones.map(m=>m.id===d.id?item:m):[...state.milestones,item];save();closeModal();render();toast('A moment worth remembering, kept.');return;
 }
 if(formId==='idea-form'){
   const item={id:d.id||uniqueId(),title:d.title.trim(),description:d.description||'',stage:d.stage,tag:d.tag||'',source:'From you'};
   state.ideas=d.id?state.ideas.map(i=>i.id===d.id?item:i):[...state.ideas,item];save();closeModal();render();toast('Good ideas deserve a home.');return;
 }
 if(formId==='letter-form'){
   const current=state.letters.find(x=>x.id===d.id);if(current && !isUnlocked(current)){toast('Sealed letters can’t be edited before their opening day.','error');return;}
   const item={id:d.id||uniqueId(),title:d.title.trim(),date:current?.date||todayISO(),unlockAt:d.unlockAt,from:'From you',text:d.text.trim(),createdBy:'you'};
   state.letters=d.id?state.letters.map(l=>l.id===d.id?item:l):[...state.letters,item];save();closeModal();render();toast('Your words have been saved for another day.');
 }
}
function deletion(kind,id){
 const labels={project:'project',tool:'tool',milestone:'milestone',idea:'idea',letter:'letter'};
 if(!window.confirm(`Delete this ${labels[kind]} from this device? This cannot be undone unless you have an exported backup.`))return;
 if(kind==='project'){state.projects=state.projects.filter(p=>p.id!==id);state.milestones=state.milestones.map(m=>m.projectId===id?{...m,projectId:''}:m);}
 if(kind==='tool'){const tool=state.tools.find(t=>t.id===id);if(tool?.builtIn){toast('This built-in connection can be configured, but not removed.');return;}state.tools=state.tools.filter(t=>t.id!==id);}
 if(kind==='milestone')state.milestones=state.milestones.filter(m=>m.id!==id);
 if(kind==='idea')state.ideas=state.ideas.filter(i=>i.id!==id);
 if(kind==='letter')state.letters=state.letters.filter(l=>l.id!==id);
 save();closeModal();render();toast('Removed from this device.');
}
function exportBackup(){
 try {
  const backup=createUnifiedBackup(localStorage);
  const data=JSON.stringify(backup,null,2);
  const blob=new Blob([data],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download=`agora-zion-backup-${todayISO()}.json`;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
  notifications.recordExport();
  toast('Unified backup downloaded: Agora shell and all embedded workspaces.');
 } catch(error) { toast(error.message||'Could not create a unified backup.','error'); }
}
async function importBackup(file){
 if(!file)return;
 try{
  if(file.size>50_000_000)throw new Error('The backup exceeds the 50 MB safety limit.');
  const incoming=JSON.parse(await file.text());
  if(incoming?.format==='agora-zion-unified-backup'){
   validateUnifiedBackup(incoming);
   if(!window.confirm('Restore all Agora Zion workspaces from this backup? Existing data in the listed workspace storage slots will be replaced. A rollback snapshot will be used if storage writes fail.'))return;
   restoreUnifiedBackup(incoming,localStorage);
   window.alert('Agora Zion backup restored. The page will reload to reopen every workspace with the restored data.');
   location.reload();
   return;
  }
  const next=normalizeState(incoming);
  if(!window.confirm('This is a legacy Echo-only backup. Restore the Agora shell only? Your other workspaces will remain unchanged.'))return;
  state=next;save();render();toast('Agora shell backup restored. Other workspaces were left unchanged.');
 }catch(error){toast(error.message||'Could not read this backup.','error');}
}
async function githubSync(){
 const button=document.querySelector('[data-action="sync-github"]');if(button){button.disabled=true;button.textContent='Checking GitHub…';}
 try{
   const username=state.profile.github;
   const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),9500);
   let profile, repos;
   try{
     const [pr,rr]=await Promise.all([fetch(`https://api.github.com/users/${encodeURIComponent(username)}`,{headers:{Accept:'application/vnd.github+json'},signal:ctrl.signal}),fetch(`https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=20&type=owner`,{headers:{Accept:'application/vnd.github+json'},signal:ctrl.signal})]);
     if(!pr.ok||!rr.ok)throw new Error(pr.status===403||rr.status===403?'GitHub is rate-limiting public requests. Try again later.':`Public GitHub data for ${username} could not be retrieved.`);
     [profile,repos]=await Promise.all([pr.json(),rr.json()]);
   }finally{clearTimeout(timer);}
   state.github={checkedAt:new Date().toISOString(),repoCount:profile.public_repos??0,recent:repos.slice(0,6).map(r=>({name:r.name,url:safeUrl(r.html_url),description:r.description||'',updated:r.pushed_at||r.updated_at||''}))};
   save();render();toast('Your public GitHub pulse is up to date.');
 }catch(err){render();toast(err.name==='AbortError'?'GitHub took too long to respond. Try again when online.':err.message||'GitHub is unavailable right now.','error');}
}
function handleClick(event){
  const workspaceStat=event.target.closest('[data-activity-workspace]');
  if(workspaceStat?.dataset?.activityWorkspace){activityWorkspaceFilter=workspaceStat.dataset.activityWorkspace;render();return;}
 const target=event.target.closest('[data-action]');if(!target)return;
 const a=target.dataset.action,id=target.dataset.id;
 if(['connect-github','install-github-app','refresh-github','logout-github'].includes(a)){handleConnectAction(a,toast,main).catch(error=>toast(error.message||'Echo Connect could not complete that action.','error'));return;}
 if(a==='retry-prince-ai'){retryPrinceAI();return;}
 if(a==='reload-workspace'){
   const shell=target.closest('[data-workspace-shell]');
   const frame=shell?.querySelector('iframe[data-workspace-frame]');
   const status=shell?.querySelector('[data-frame-status]');
   if(frame){
     if(frame.dataset.handshakeTimer){clearTimeout(Number(frame.dataset.handshakeTimer));delete frame.dataset.handshakeTimer;}
     frame.dataset.workspaceReady='false';
     if(shell)shell.dataset.frameState='loading';
     if(status)status.lastChild ? status.lastChild.textContent='Opening workspace…' : status.textContent='Opening workspace…';
     frame.src=frame.src;
     const timer=setTimeout(()=>{
       if(frame.dataset.workspaceReady!=='true'){
         if(shell)shell.dataset.frameState='error';
         if(status)status.lastChild ? status.lastChild.textContent='Workspace did not respond. Try Reload or open standalone.' : status.textContent='Workspace did not respond. Try Reload or open standalone.';
       }
     },12000);
     frame.dataset.handshakeTimer=String(timer);
   }
   return;
 }
 if(a==='set-theme'){
   const next=target.dataset.theme;
   if(isTheme(next)){
     state.profile.theme=next;save();render();
     toast('Appearance updated.');
   }
   return;
 }
 if(a==='close-modal')closeModal();
 if(a==='universe-mode'){
   const mode=target.dataset.mode;
   if(canvas?.setMode(mode)){
     document.querySelectorAll('[data-action="universe-mode"]').forEach(button=>{
       const active=button.dataset.mode===mode;
       button.classList.toggle('active',active);
       button.setAttribute('aria-pressed',String(active));
     });
   }
   return;
 }
 if(a==='universe-depth'){
   const moved=canvas?.moveSelectedDepth(Number(target.dataset.delta)||0);
   if(!moved)toast('Select a planet in the constellation first.');
   return;
 }
 if(a==='delete-connection'){
   connections=connections.filter(item=>item.id!==id);
   if(!persistConnections(localStorage,connections)){connections=loadConnections(localStorage);toast('Connection could not be removed.','error');return;}
   render();toast('Connection removed.');return;
 }
 if(a==='new-tool')toolEditor();
 if(a==='edit-tool')toolEditor(id);
 if(a==='delete-tool')deletion('tool',id);
 if(a==='filter-tools'){toolFilter=target.dataset.filter||'all';render();}
 if(a==='new-project')projectEditor();
 if(a==='project-detail')openProject(id);
 if(a==='edit-project')projectEditor(id);
 if(a==='delete-project')deletion('project',id);
 if(a==='filter-universe'){universeFilter=target.dataset.filter;render();}
 if(a==='new-milestone')milestoneEditor();
 if(a==='edit-milestone')milestoneEditor(id);
 if(a==='delete-milestone')deletion('milestone',id);
 if(a==='new-idea')ideaEditor(null,target.dataset.stage||'spark');
 if(a==='edit-idea')ideaEditor(id);
 if(a==='promote-idea')promoteIdea(id);
 if(a==='delete-idea')deletion('idea',id);
 if(a==='new-letter')letterEditor();
 if(a==='read-letter')openLetter(id);
 if(a==='edit-letter')letterEditor(id);
 if(a==='delete-letter')deletion('letter',id);
 if(a==='export')exportBackup();
 if(a==='import')document.querySelector('#import-input')?.click();
 if(a==='reset'){
   if(window.confirm('Permanently reset all Echo data in this browser? This cannot be undone. Export a backup first if you want to keep anything.')){
     state=normalizeState(JSON.parse(JSON.stringify(DEFAULT_STATE)));save();render();toast('A fresh beginning. Your starter constellation is back.');
   }
 }
 if(a==='sync-github')githubSync();
 if(a==='install-app'){
   if(installPrompt){installPrompt.prompt();installPrompt.userChoice.finally(()=>{installPrompt=null;});}
   else toast('In a supported browser, use its menu and choose “Install app” or “Add to Home screen”.');
 }
}
function handleChange(event){
  if(event.target.id==='activity-workspace-filter'){activityWorkspaceFilter=event.target.value;render();return;}
  if(event.target.id==='activity-range-filter'){activityRangeFilter=event.target.value;render();return;}
 if(event.target.matches('[data-privacy-workspace][data-privacy-capability]')){updateWorkspacePermission(event.target.dataset.privacyWorkspace,event.target.dataset.privacyCapability,event.target.checked);return;}
 if(event.target.id==='motion-toggle'){state.profile.reducedMotion=event.target.checked;save();render();}
 if(event.target.id==='import-input'){importBackup(event.target.files?.[0]);event.target.value='';}
}
function handleInput(event) {if(event.target.id==='universe-search'){universeSearch=event.target.value;updateUniverseSearch();}if(event.target.id==='tool-search'){toolSearch=event.target.value;updateToolDirectory();}if(event.target.id==='connect-repo-search'){updateConnectRepoSearch(main,event.target.value);}}
function init(){
 initEchoAI({ getWorkspaceAIContext: () => buildWorkspaceIntelligenceContext(workspaceContexts, privacySettings, activityLog) });
 window.addEventListener('storage',event=>{
  if(event.key!==STORAGE_KEY || !event.newValue)return;
  try{
   const incoming=normalizeState(JSON.parse(event.newValue));
   if(incoming.profile.theme===state.profile.theme)return;
   state.profile.theme=incoming.profile.theme;
   theme();
   syncEmbeddedTheme();
   if(routeName()==='settings')render();
  }catch{}
 });
 window.addEventListener('message',event=>{
  if(event.data?.type==='agora:search-index'){handleSearchIndexMessage(event);return;}
  const frames=[...document.querySelectorAll('iframe[data-module], #engineering-frame')];
  const princeFrame=frames.find(item=>item.dataset.module==='prince-ai');
  if(princeFrame && isPrinceAIReadyMessage(event,princeFrame.contentWindow)){
   princeFrame.dataset.workspaceReady='true';
   const fallback=main.querySelector('[data-princeai-offline]');
   if(fallback)fallback.hidden=true;
   postPrinceAITheme(princeFrame.contentWindow,state.profile.theme,echoThemeTokens());
   return;
  }
  if(event.origin!==location.origin)return;
  const frame=frames.find(item=>item.contentWindow===event.source);
  if(!frame)return;
  if(event.data?.type==='agora:workspace-activity'){handleWorkspaceActivityMessage(event,frame);return;}
    if(event.data?.type==='agora:workspace-context'){handleWorkspaceContextMessage(event,frame);return;}
  if(event.data?.type==='echo:lumen-resize'){
   const height=Number(event.data.height);
   if(Number.isFinite(height))frame.style.height=`${Math.min(8000,Math.max(900,Math.ceil(height)))}px`;
  }
  if(event.data?.type==='agora:workspace-ready'){
   frame.dataset.workspaceReady='true';
   if(frame.dataset.handshakeTimer){clearTimeout(Number(frame.dataset.handshakeTimer));delete frame.dataset.handshakeTimer;}
   const shell=frame.closest('[data-workspace-shell]');
   const frameStatus=shell?.querySelector('[data-frame-status]');
   if(shell)shell.dataset.frameState='ready';
   if(frameStatus?.lastChild)frameStatus.lastChild.textContent='Workspace ready';
   frame.contentWindow?.postMessage({
    type:'agora:theme',
    theme:state.profile.theme,
    tokens:echoThemeTokens(),
   },location.origin);
   sendWorkspacePermissions(frame);
  }
 });
 theme();
 if(!location.hash)history.replaceState(null,'','#/home');
 window.addEventListener('hashchange',()=>{render();window.scrollTo({top:0,behavior:'instant'});});
 document.addEventListener('pointerdown',event=>{
   const orbit=event.target.closest('.galaxy-orbit');if(!orbit||event.target.closest('.galaxy-planet'))return;
   const rect=orbit.getBoundingClientRect(),cx=rect.left+rect.width/2,cy=rect.top+rect.height/2;
   orbit.dataset.dragging='true';orbit.dataset.dragStartAngle=String(Math.atan2(event.clientY-cy,event.clientX-cx)*180/Math.PI);
   orbit.dataset.dragBase=String(Number(orbit.dataset.manualAngle)||0);orbit.classList.add('is-manual');orbit.setPointerCapture?.(event.pointerId);
 });
 document.addEventListener('pointermove',event=>{
   const orbit=document.querySelector('.galaxy-orbit[data-dragging="true"]');if(!orbit)return;
   const rect=orbit.getBoundingClientRect(),cx=rect.left+rect.width/2,cy=rect.top+rect.height/2;
   const angle=Math.atan2(event.clientY-cy,event.clientX-cx)*180/Math.PI;
   const delta=angle-Number(orbit.dataset.dragStartAngle);
   const value=Number(orbit.dataset.dragBase)+delta;orbit.dataset.manualAngle=String(value);orbit.style.transform=`translate(-50%,-50%) rotate(${value}deg)`;
 });
 document.addEventListener('pointerup',()=>document.querySelectorAll('.galaxy-orbit[data-dragging="true"]').forEach(orbit=>{delete orbit.dataset.dragging;}));
 document.addEventListener('pointercancel',()=>document.querySelectorAll('.galaxy-orbit[data-dragging="true"]').forEach(orbit=>{delete orbit.dataset.dragging;}));
 try { activityLog = loadActivity(localStorage); activitySnapshot = snapshotState(state); } catch { activityLog = []; }
 initCommandPalette({
   getState: () => state,
   getActivity: () => activityLog,
   getExternal: () => [...externalSearchIndex.values()].flat(),
    openExternalRecord: openExternalWorkspaceRecord,
   go: route => { location.hash = '/' + route; },
   invoke: (action, dataset = {}) => {
     const trigger = document.createElement('button');
     trigger.dataset.action = action;
     for (const [key, value] of Object.entries(dataset)) trigger.dataset[key] = value;
     handleClick({ target: trigger });
   }
 });
 notifications = initNotifications({
   getActivity: () => activityLog,
   getLetters: () => state.letters,
   go: route => { location.hash = '/' + route; },
   invoke: (action, dataset = {}) => {
     const trigger = document.createElement('button');
     trigger.dataset.action = action;
     for (const [key, value] of Object.entries(dataset)) trigger.dataset[key] = value;
     handleClick({ target: trigger });
   }
 });
 document.addEventListener('click',handleClick);
 document.addEventListener('submit',handleSubmit);
 document.addEventListener('change',handleChange);
 document.addEventListener('input',handleInput);
 document.querySelector('#avatar-button').addEventListener('click',()=>location.hash='/settings');
 document.querySelector('#editor-modal').addEventListener('click',event=>{if(event.target===dialog)closeModal();});
 window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;});
 render();
 finishConnectOAuth().then(handled=>{if(handled)render();}).catch(error=>toast(error.message||'GitHub sign-in could not be completed.','error'));
 if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
   const hadController = Boolean(navigator.serviceWorker.controller);
   navigator.serviceWorker.addEventListener('controllerchange', () => {
     if (hadController) location.reload();
   }, { once: true });
   navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
     .then(registration => registration.update())
     .catch(() => {});
 }
}
init();
