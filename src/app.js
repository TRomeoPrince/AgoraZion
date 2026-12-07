import { CATEGORIES, STATUSES, IDEA_STAGES, DEFAULT_STATE, TOOL_CATEGORIES } from './data.js';
import { STORAGE_KEY, loadState, normalizeState, persistState, todayISO, uniqueId, isUnlocked, safeUrl } from './storage.js';
import { e, shortDate, niceDate, tag, status, external, emptyState, sectionTop } from './ui.js';
import { UniverseCanvas, SHARED_UNIVERSE_VIEW } from './universe.js';
import { renderConnectPage, loadConnectPage, handleConnectAction, finishConnectOAuth, updateConnectRepoSearch } from './connect.js';
import './workspace-bridge.js';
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
const labels = { home: 'Overview', universe: 'The Universe', tools: 'Workspace Directory', connect: 'Agora Connect', engineering: 'Engineering Memory', 'prince-os': 'Founder OS', 'prince-ai': 'PrinceAI · SENTINEL', 'little-universe': 'Little Universe', lumen: 'LUMEN · Keepsakes', timeline: 'Time Machine', lab: 'Idea Laboratory', vault: 'Legacy Vault', settings: 'Appearance & Settings' };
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
const routeName = () => { const r = location.hash.replace(/^#\/?/, '').split('?')[0]; return Object.hasOwn(labels, r) ? r : 'home'; };

function save() {
  if (!persistState(state)) toast('This browser could not save your changes. Export a backup to keep them.', 'error');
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
  const colors = { light: '#f7f6f2', dark: '#121a27', 'continuum-light': '#f5f7f3', 'continuum-dark': '#0e1916', 'little-universe-light': '#faf8f3', 'little-universe-dark': '#10182c' };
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
  syncEmbeddedTheme();
  const node = main.querySelector('canvas');
  if (node && route === 'home') {
    canvas = new UniverseCanvas(node, state.projects.slice(0, 9), {
      compact: true,
      onSelect: openProject,
      onTransform: saveProjectTransform,
      reducedMotion: state.profile.reducedMotion,
    });
    if (selectedProject && state.projects.slice(0, 9).some(project => project.id === selectedProject)) {
      canvas.setSelected(selectedProject);
    }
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
function renderEngineering() {
  return `
    <div class="home-head">
      <div><div class="eyebrow">THE WORK BEHIND THE JOURNEY</div><h1>Your work deserves <em>continuity.</em></h1>
      <p>Technical memory for the projects you build — connected to your Agora Zion universe.</p></div>
      <div class="handwritten">keep building ↗</div>
    </div>
    <section class="surface-card section-card" style="padding:0;overflow:hidden">
      <div style="padding:22px 24px 12px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <div><div class="eyebrow">ENGINEERING MEMORY / CONTINUUM</div><h2 style="margin:7px 0 4px">Your projects, their history, and the why.</h2>
        <p style="margin:0;color:var(--muted)">Repository activity, architecture, decisions, time capsules and portable AI handovers.</p></div>
        <a class="text-link" href="https://github.com/TRomeoPrince/CONTINUUM" target="_blank" rel="noopener noreferrer">Original project ↗</a>
      </div>
      <iframe id="engineering-frame" title="CONTINUUM engineering memory workspace" src="continuum/index.html?embed=1&theme=${encodeURIComponent(state.profile.theme)}" loading="eager"
        style="display:block;width:100%;height:calc(100vh - 205px);min-height:720px;border:0;background:var(--surface)"
        referrerpolicy="no-referrer"></iframe>
    </section>`;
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
    <section class="surface-card section-card little-universe-shell" style="padding:0;overflow:hidden">
      <div class="little-universe-intro">
        <div><div class="eyebrow">AGORA ZION / LITTLE UNIVERSE</div><h2>Your friendship, among the stars.</h2>
        <p>Make memories into stars, write a personal letter, and create a standalone keepsake to share.</p></div>
        <a class="text-link" href="https://github.com/TRomeoPrince/rand0" target="_blank" rel="noopener noreferrer">Original project ↗</a>
      </div>
      <iframe class="little-universe-frame" data-module="little-universe" title="Little Universe friendship keepsake" src="little-universe/index.html?embed=1" loading="lazy" referrerpolicy="no-referrer"></iframe>
    </section>`;
}
function renderLumen() {
  return `
    <div class="home-head">
      <div><div class="eyebrow">A PLACE FOR THE MOMENTS THAT MATTER</div><h1>Keep a little light <em>close.</em></h1>
      <p>Memories, ideas, victories and letters to your future self — held in one quiet corner of Echo.</p></div>
      <div class="handwritten">some things deserve to stay ↗</div>
    </div>
    <section class="surface-card section-card lumen-shell" style="padding:0;overflow:hidden">
      <div class="lumen-intro">
        <div><div class="eyebrow">ECHO / LUMEN · MEMORY GARDEN</div><h2>Your memories, among the stars.</h2>
        <p>Capture moments, revisit your constellation, write future letters, and keep portable backups. LUMEN keeps its own private archive inside Echo.</p></div>
        <a class="text-link" href="https://github.com/TRomeoPrince/random4" target="_blank" rel="noopener noreferrer">Source archive ↗</a>
      </div>
      <iframe class="lumen-frame" data-module="lumen" title="LUMEN memory and keepsake workspace" src="lumen/index.html?embed=1" loading="lazy" referrerpolicy="no-referrer"></iframe>
    </section>`;
}

function renderPrinceOS() {
  return `
    <div class="home-head">
      <div><div class="eyebrow">THE FOUNDER'S COMMAND CENTER</div><h1>Bring the work <em>into focus.</em></h1>
      <p>Projects, missions, finances, ideas and long-range plans — gathered in one independent workspace inside Echo.</p></div>
      <div class="handwritten">keep building ↗</div>
    </div>
    <section class="surface-card section-card" style="padding:0;overflow:hidden">
      <div style="padding:22px 24px 12px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <div><div class="eyebrow">ECHO / PRINCE OS</div><h2 style="margin:7px 0 4px">Your work, your command center.</h2>
        <p style="margin:0;color:var(--muted)">PRINCE OS keeps its own projects, missions, finance journal, notes, AI Council and 2030 Time Capsule.</p></div>
        <a class="text-link" href="https://github.com/TRomeoPrince/Random1" target="_blank" rel="noopener noreferrer">Standalone source ↗</a>
      </div>
      <iframe id="prince-os-frame" data-module="prince-os" title="PRINCE OS Founder Command Center workspace" src="prince-os/index.html?embed=1" loading="eager"
        style="display:block;width:100%;height:calc(100vh - 205px);min-height:760px;border:0;background:var(--surface)"
        referrerpolicy="no-referrer"></iframe>
    </section>`;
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
  const stars = "<i class=\"galaxy-star dust\" style=\"--x:1.905717151454363%;--y:4.339051463168516%;--star-size:1.2px;--delay:-0s;--twinkle:3.2s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:9.227683049147442%;--y:18.163471241170534%;--star-size:1px;--delay:-1.7s;--twinkle:4.300000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:16.54964894684052%;--y:31.98789101917255%;--star-size:1px;--delay:-3.4s;--twinkle:5.4s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:23.8716148445336%;--y:45.81231079717457%;--star-size:1.2px;--delay:-5.1s;--twinkle:3.8000000000000003s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:31.19358074222668%;--y:59.636730575176585%;--star-size:1px;--delay:-0.9s;--twinkle:4.9s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:38.515546639919755%;--y:73.46115035317861%;--star-size:1px;--delay:-2.6s;--twinkle:3.3000000000000003s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:45.83751253761284%;--y:87.28557013118062%;--star-size:1.2px;--delay:-4.3s;--twinkle:4.4s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:53.159478435305914%;--y:1.1099899091826437%;--star-size:1px;--delay:-0.1s;--twinkle:5.5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:60.48144433299899%;--y:14.934409687184662%;--star-size:1px;--delay:-1.8s;--twinkle:3.9000000000000004s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:67.80341023069207%;--y:28.75882946518668%;--star-size:1.2px;--delay:-3.5s;--twinkle:5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:75.12537612838516%;--y:42.583249243188696%;--star-size:1px;--delay:-5.2s;--twinkle:3.4000000000000004s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:82.44734202607823%;--y:56.40766902119071%;--star-size:1px;--delay:-1s;--twinkle:4.5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:89.76930792377131%;--y:70.23208879919274%;--star-size:1.2px;--delay:-2.7s;--twinkle:5.6s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:97.09127382146438%;--y:84.05650857719475%;--star-size:1px;--delay:-4.4s;--twinkle:4s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:4.413239719157472%;--y:97.88092835519677%;--star-size:1px;--delay:-0.2s;--twinkle:5.1s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:11.735205616850552%;--y:11.70534813319879%;--star-size:1.2px;--delay:-1.9s;--twinkle:3.5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:19.05717151454363%;--y:25.529767911200807%;--star-size:1px;--delay:-3.6s;--twinkle:4.6s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:26.37913741223671%;--y:39.354187689202824%;--star-size:1px;--delay:-5.3s;--twinkle:5.7s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:33.701103309929785%;--y:53.17860746720484%;--star-size:1.2px;--delay:-1.1s;--twinkle:4.1000000000000005s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:41.02306920762287%;--y:67.00302724520687%;--star-size:1px;--delay:-2.8s;--twinkle:5.2s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:48.345035105315944%;--y:80.82744702320888%;--star-size:1px;--delay:-4.5s;--twinkle:3.6s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:55.66700100300903%;--y:94.6518668012109%;--star-size:1.2px;--delay:-0.3s;--twinkle:4.7s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:62.9889669007021%;--y:8.476286579212916%;--star-size:1px;--delay:-2s;--twinkle:5.800000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:70.31093279839519%;--y:22.300706357214935%;--star-size:1px;--delay:-3.7s;--twinkle:4.2s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:77.63289869608826%;--y:36.12512613521695%;--star-size:1.2px;--delay:-5.4s;--twinkle:5.300000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:84.95486459378134%;--y:49.94954591321897%;--star-size:1px;--delay:-1.2s;--twinkle:3.7s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:92.27683049147441%;--y:63.77396569122099%;--star-size:1px;--delay:-2.9s;--twinkle:4.800000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:99.59879638916749%;--y:77.598385469223%;--star-size:1.2px;--delay:-4.6s;--twinkle:3.2s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:6.920762286860581%;--y:91.42280524722503%;--star-size:1px;--delay:-0.4s;--twinkle:4.300000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:14.24272818455366%;--y:5.247225025227043%;--star-size:1px;--delay:-2.1s;--twinkle:5.4s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:21.56469408224674%;--y:19.071644803229063%;--star-size:1.2px;--delay:-3.8s;--twinkle:3.8000000000000003s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:28.886659979939818%;--y:32.89606458123108%;--star-size:1px;--delay:-5.5s;--twinkle:4.9s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:36.2086258776329%;--y:46.7204843592331%;--star-size:1px;--delay:-1.3s;--twinkle:3.3000000000000003s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:43.53059177532597%;--y:60.544904137235115%;--star-size:1.2px;--delay:-3s;--twinkle:4.4s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:50.85255767301906%;--y:74.36932391523713%;--star-size:1px;--delay:-4.7s;--twinkle:5.5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:58.17452357071213%;--y:88.19374369323916%;--star-size:1px;--delay:-0.5s;--twinkle:3.9000000000000004s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:65.49648946840522%;--y:2.0181634712411705%;--star-size:1.2px;--delay:-2.2s;--twinkle:5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:72.81845536609829%;--y:15.842583249243189%;--star-size:1px;--delay:-3.9s;--twinkle:3.4000000000000004s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:80.14042126379137%;--y:29.667003027245208%;--star-size:1px;--delay:-5.6s;--twinkle:4.5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:87.46238716148444%;--y:43.491422805247225%;--star-size:1.2px;--delay:-1.4s;--twinkle:5.6s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:94.78435305917753%;--y:57.31584258324924%;--star-size:1px;--delay:-3.1s;--twinkle:4s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:2.1063189568706115%;--y:71.14026236125126%;--star-size:1px;--delay:-4.8s;--twinkle:5.1s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:9.42828485456369%;--y:84.96468213925328%;--star-size:1.2px;--delay:-0.6s;--twinkle:3.5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:16.75025075225677%;--y:98.7891019172553%;--star-size:1px;--delay:-2.3s;--twinkle:4.6s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:24.072216649949848%;--y:12.613521695257315%;--star-size:1px;--delay:-4s;--twinkle:5.7s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:31.394182547642927%;--y:26.437941473259333%;--star-size:1.2px;--delay:-5.7s;--twinkle:4.1000000000000005s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:38.716148445336%;--y:40.26236125126135%;--star-size:1px;--delay:-1.5s;--twinkle:5.2s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:46.038114343029086%;--y:54.08678102926337%;--star-size:1px;--delay:-3.2s;--twinkle:3.6s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:53.36008024072216%;--y:67.91120080726539%;--star-size:1.2px;--delay:-4.9s;--twinkle:4.7s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:60.682046138415245%;--y:81.73562058526741%;--star-size:1px;--delay:-0.7s;--twinkle:5.800000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:68.00401203610832%;--y:95.56004036326942%;--star-size:1px;--delay:-2.4s;--twinkle:4.2s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:75.3259779338014%;--y:9.384460141271443%;--star-size:1.2px;--delay:-4.1s;--twinkle:5.300000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:82.64794383149447%;--y:23.20887991927346%;--star-size:1px;--delay:-5.8s;--twinkle:3.7s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:89.96990972918756%;--y:37.03329969727548%;--star-size:1px;--delay:-1.6s;--twinkle:4.800000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:97.29187562688064%;--y:50.8577194752775%;--star-size:1.2px;--delay:-3.3s;--twinkle:3.2s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:4.613841524573721%;--y:64.68213925327952%;--star-size:1px;--delay:-5s;--twinkle:4.300000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:11.9358074222668%;--y:78.50655903128153%;--star-size:1px;--delay:-0.8s;--twinkle:5.4s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:19.257773319959878%;--y:92.33097880928355%;--star-size:1.2px;--delay:-2.5s;--twinkle:3.8000000000000003s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:26.579739217652957%;--y:6.15539858728557%;--star-size:1px;--delay:-4.2s;--twinkle:4.9s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:33.90170511534603%;--y:19.97981836528759%;--star-size:1px;--delay:-0s;--twinkle:3.3000000000000003s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:41.223671013039116%;--y:33.80423814328961%;--star-size:1.2px;--delay:-1.7s;--twinkle:4.4s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:48.54563691073219%;--y:47.62865792129163%;--star-size:1px;--delay:-3.4s;--twinkle:5.5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:55.867602808425275%;--y:61.453077699293644%;--star-size:1px;--delay:-5.1s;--twinkle:3.9000000000000004s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:63.18956870611835%;--y:75.27749747729565%;--star-size:1.2px;--delay:-0.9s;--twinkle:5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:70.51153460381143%;--y:89.10191725529768%;--star-size:1px;--delay:-2.6s;--twinkle:3.4000000000000004s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:77.8335005015045%;--y:2.9263370332996974%;--star-size:1px;--delay:-4.3s;--twinkle:4.5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:85.15546639919759%;--y:16.750756811301716%;--star-size:1.2px;--delay:-0.1s;--twinkle:5.6s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:92.47743229689067%;--y:30.575176589303734%;--star-size:1px;--delay:-1.8s;--twinkle:4s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:99.79939819458374%;--y:44.399596367305755%;--star-size:1px;--delay:-3.5s;--twinkle:5.1s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:7.12136409227683%;--y:58.22401614530777%;--star-size:1.2px;--delay:-5.2s;--twinkle:3.5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:14.443329989969909%;--y:72.04843592330978%;--star-size:1px;--delay:-1s;--twinkle:4.6s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:21.765295887662987%;--y:85.8728557013118%;--star-size:1px;--delay:-2.7s;--twinkle:5.7s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:29.087261785356066%;--y:99.69727547931382%;--star-size:1.2px;--delay:-4.4s;--twinkle:4.1000000000000005s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:36.409227683049146%;--y:13.521695257315843%;--star-size:1px;--delay:-0.2s;--twinkle:5.2s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:43.73119358074222%;--y:27.34611503531786%;--star-size:1px;--delay:-1.9s;--twinkle:3.6s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:51.053159478435305%;--y:41.170534813319875%;--star-size:1.2px;--delay:-3.6s;--twinkle:4.7s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:58.37512537612838%;--y:54.9949545913219%;--star-size:1px;--delay:-5.3s;--twinkle:5.800000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:65.69709127382146%;--y:68.81937436932391%;--star-size:1px;--delay:-1.1s;--twinkle:4.2s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:73.01905717151453%;--y:82.64379414732593%;--star-size:1.2px;--delay:-2.8s;--twinkle:5.300000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:80.34102306920762%;--y:96.46821392532794%;--star-size:1px;--delay:-4.5s;--twinkle:3.7s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:87.6629889669007%;--y:10.292633703329969%;--star-size:1px;--delay:-0.3s;--twinkle:4.800000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:94.98495486459377%;--y:24.117053481331986%;--star-size:1.2px;--delay:-2s;--twinkle:3.2s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:2.3069207622868606%;--y:37.941473259334%;--star-size:1px;--delay:-3.7s;--twinkle:4.300000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:9.628886659979939%;--y:51.76589303733602%;--star-size:1px;--delay:-5.4s;--twinkle:5.4s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:16.950852557673016%;--y:65.59031281533804%;--star-size:1.2px;--delay:-1.2s;--twinkle:3.8000000000000003s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:24.272818455366096%;--y:79.41473259334006%;--star-size:1px;--delay:-2.9s;--twinkle:4.9s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:31.594784353059175%;--y:93.23915237134207%;--star-size:1px;--delay:-4.6s;--twinkle:3.3000000000000003s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:38.91675025075225%;--y:7.063572149344097%;--star-size:1.2px;--delay:-0.4s;--twinkle:4.4s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:46.238716148445334%;--y:20.887991927346114%;--star-size:1px;--delay:-2.1s;--twinkle:5.5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:53.56068204613841%;--y:34.71241170534813%;--star-size:1px;--delay:-3.8s;--twinkle:3.9000000000000004s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:60.88264794383149%;--y:48.53683148335015%;--star-size:1.2px;--delay:-5.5s;--twinkle:5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:68.20461384152458%;--y:62.361251261352166%;--star-size:1px;--delay:-1.3s;--twinkle:3.4000000000000004s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:75.52657973921765%;--y:76.18567103935419%;--star-size:1px;--delay:-3s;--twinkle:4.5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:82.84854563691073%;--y:90.0100908173562%;--star-size:1.2px;--delay:-4.7s;--twinkle:5.6s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:90.1705115346038%;--y:3.834510595358224%;--star-size:1px;--delay:-0.5s;--twinkle:4s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:97.49247743229688%;--y:17.658930373360242%;--star-size:1px;--delay:-2.2s;--twinkle:5.1s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:4.814443329989969%;--y:31.48335015136226%;--star-size:1.2px;--delay:-3.9s;--twinkle:3.5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:12.136409227683048%;--y:45.30776992936428%;--star-size:1px;--delay:-5.6s;--twinkle:4.6s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:19.458375125376126%;--y:59.132189707366294%;--star-size:1px;--delay:-1.4s;--twinkle:5.7s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:26.780341023069205%;--y:72.95660948536832%;--star-size:1.2px;--delay:-3.1s;--twinkle:4.1000000000000005s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:34.10230692076229%;--y:86.78102926337033%;--star-size:1px;--delay:-4.8s;--twinkle:5.2s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:41.424272818455364%;--y:0.6054490413723511%;--star-size:1px;--delay:-0.6s;--twinkle:3.6s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:48.74623871614844%;--y:14.429868819374368%;--star-size:1.2px;--delay:-2.3s;--twinkle:4.7s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:56.06820461384152%;--y:28.254288597376387%;--star-size:1px;--delay:-4s;--twinkle:5.800000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:63.3901705115346%;--y:42.078708375378405%;--star-size:1px;--delay:-5.7s;--twinkle:4.2s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:70.71213640922768%;--y:55.90312815338042%;--star-size:1.2px;--delay:-1.5s;--twinkle:5.300000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:78.03410230692076%;--y:69.72754793138245%;--star-size:1px;--delay:-3.2s;--twinkle:3.7s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:85.35606820461383%;--y:83.55196770938446%;--star-size:1px;--delay:-4.9s;--twinkle:4.800000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:92.67803410230691%;--y:97.37638748738648%;--star-size:1.2px;--delay:-0.7s;--twinkle:3.2s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:0%;--y:11.200807265388496%;--star-size:1px;--delay:-2.4s;--twinkle:4.300000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:7.321965897693079%;--y:25.025227043390515%;--star-size:1px;--delay:-4.1s;--twinkle:5.4s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:14.643931795386157%;--y:38.84964682139253%;--star-size:1.2px;--delay:-5.8s;--twinkle:3.8000000000000003s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:21.965897693079235%;--y:52.67406659939455%;--star-size:1px;--delay:-1.6s;--twinkle:4.9s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:29.287863590772314%;--y:66.49848637739657%;--star-size:1px;--delay:-3.3s;--twinkle:3.3000000000000003s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:36.609829488465394%;--y:80.32290615539858%;--star-size:1.2px;--delay:-5s;--twinkle:4.4s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:43.93179538615847%;--y:94.14732593340061%;--star-size:1px;--delay:-0.8s;--twinkle:5.5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:51.25376128385155%;--y:7.971745711402623%;--star-size:1px;--delay:-2.5s;--twinkle:3.9000000000000004s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:58.57572718154463%;--y:21.79616548940464%;--star-size:1.2px;--delay:-4.2s;--twinkle:5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:65.89769307923771%;--y:35.62058526740666%;--star-size:1px;--delay:-0s;--twinkle:3.4000000000000004s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:73.21965897693079%;--y:49.44500504540868%;--star-size:1px;--delay:-1.7s;--twinkle:4.5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:80.54162487462386%;--y:63.269424823410695%;--star-size:1.2px;--delay:-3.4s;--twinkle:5.6s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:87.86359077231694%;--y:77.09384460141271%;--star-size:1px;--delay:-5.1s;--twinkle:4s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:95.18555667001003%;--y:90.91826437941474%;--star-size:1px;--delay:-0.9s;--twinkle:5.1s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:2.507522567703109%;--y:4.74268415741675%;--star-size:1.2px;--delay:-2.6s;--twinkle:3.5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:9.829488465396189%;--y:18.567103935418768%;--star-size:1px;--delay:-4.3s;--twinkle:4.6s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:17.151454363089268%;--y:32.39152371342079%;--star-size:1px;--delay:-0.1s;--twinkle:5.7s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:24.473420260782344%;--y:46.215943491422806%;--star-size:1.2px;--delay:-1.8s;--twinkle:4.1000000000000005s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:31.795386158475424%;--y:60.04036326942482%;--star-size:1px;--delay:-3.5s;--twinkle:5.2s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:39.1173520561685%;--y:73.86478304742684%;--star-size:1px;--delay:-5.2s;--twinkle:3.6s\" aria-hidden=\"true\"></i><i class=\"galaxy-star dust\" style=\"--x:46.43931795386158%;--y:87.68920282542886%;--star-size:1.2px;--delay:-1s;--twinkle:4.7s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:53.76128385155466%;--y:1.513622603430878%;--star-size:2px;--delay:-2.7s;--twinkle:5.800000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:61.08324974924774%;--y:15.338042381432896%;--star-size:1.6px;--delay:-4.4s;--twinkle:4.2s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:68.40521564694082%;--y:29.162462159434913%;--star-size:2px;--delay:-0.2s;--twinkle:5.300000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:75.7271815446339%;--y:42.986881937436934%;--star-size:1.6px;--delay:-1.9s;--twinkle:3.7s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:83.04914744232697%;--y:56.81130171543895%;--star-size:2px;--delay:-3.6s;--twinkle:4.800000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:90.37111334002006%;--y:70.63572149344097%;--star-size:1.6px;--delay:-5.3s;--twinkle:3.2s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:97.69307923771314%;--y:84.46014127144299%;--star-size:2px;--delay:-1.1s;--twinkle:4.300000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:5.015045135406218%;--y:98.284561049445%;--star-size:1.6px;--delay:-2.8s;--twinkle:5.4s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:12.337011033099298%;--y:12.108980827447024%;--star-size:2px;--delay:-4.5s;--twinkle:3.8000000000000003s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:19.658976930792377%;--y:25.93340060544904%;--star-size:1.6px;--delay:-0.3s;--twinkle:4.9s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:26.980942828485453%;--y:39.75782038345106%;--star-size:2px;--delay:-2s;--twinkle:3.3000000000000003s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:34.302908726178536%;--y:53.58224016145308%;--star-size:1.6px;--delay:-3.7s;--twinkle:4.4s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:41.62487462387161%;--y:67.4066599394551%;--star-size:2px;--delay:-5.4s;--twinkle:5.5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:48.94684052156469%;--y:81.2310797174571%;--star-size:1.6px;--delay:-1.2s;--twinkle:3.9000000000000004s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:56.26880641925777%;--y:95.05549949545913%;--star-size:2px;--delay:-2.9s;--twinkle:5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:63.59077231695085%;--y:8.87991927346115%;--star-size:1.6px;--delay:-4.6s;--twinkle:3.4000000000000004s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:70.91273821464392%;--y:22.70433905146317%;--star-size:2px;--delay:-0.4s;--twinkle:4.5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:78.234704112337%;--y:36.52875882946519%;--star-size:1.6px;--delay:-2.1s;--twinkle:5.6s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:85.55667001003009%;--y:50.35317860746721%;--star-size:2px;--delay:-3.8s;--twinkle:4s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:92.87863590772317%;--y:64.17759838546922%;--star-size:1.6px;--delay:-5.5s;--twinkle:5.1s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:0.20060180541624872%;--y:78.00201816347123%;--star-size:2px;--delay:-1.3s;--twinkle:3.5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:7.522567703109328%;--y:91.82643794147326%;--star-size:1.6px;--delay:-3s;--twinkle:4.6s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:14.844533600802407%;--y:5.650857719475278%;--star-size:2px;--delay:-4.7s;--twinkle:5.7s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:22.166499498495487%;--y:19.475277497477297%;--star-size:1.6px;--delay:-0.5s;--twinkle:4.1000000000000005s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:29.488465396188563%;--y:33.29969727547931%;--star-size:2px;--delay:-2.2s;--twinkle:5.2s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:36.81043129388164%;--y:47.12411705348133%;--star-size:1.6px;--delay:-3.9s;--twinkle:3.6s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:44.13239719157472%;--y:60.94853683148335%;--star-size:2px;--delay:-5.6s;--twinkle:4.7s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:51.4543630892678%;--y:74.77295660948536%;--star-size:1.6px;--delay:-1.4s;--twinkle:5.800000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:58.77632898696088%;--y:88.59737638748739%;--star-size:2px;--delay:-3.1s;--twinkle:4.2s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:66.09829488465395%;--y:2.4217961654894045%;--star-size:1.6px;--delay:-4.8s;--twinkle:5.300000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:73.42026078234704%;--y:16.24621594349142%;--star-size:2px;--delay:-0.6s;--twinkle:3.7s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:80.74222668004012%;--y:30.070635721493442%;--star-size:1.6px;--delay:-2.3s;--twinkle:4.800000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:88.0641925777332%;--y:43.895055499495456%;--star-size:2px;--delay:-4s;--twinkle:3.2s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:95.38615847542627%;--y:57.71947527749747%;--star-size:1.6px;--delay:-5.7s;--twinkle:4.300000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:2.708124373119358%;--y:71.54389505549949%;--star-size:2px;--delay:-1.5s;--twinkle:5.4s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:10.030090270812437%;--y:85.36831483350151%;--star-size:1.6px;--delay:-3.2s;--twinkle:3.8000000000000003s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:17.352056168505516%;--y:99.19273461150352%;--star-size:2px;--delay:-4.9s;--twinkle:4.9s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:24.674022066198596%;--y:13.01715438950555%;--star-size:1.6px;--delay:-0.7s;--twinkle:3.3000000000000003s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:31.99598796389167%;--y:26.841574167507567%;--star-size:2px;--delay:-2.4s;--twinkle:4.4s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:39.317953861584755%;--y:40.665993945509584%;--star-size:1.6px;--delay:-4.1s;--twinkle:5.5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:46.63991975927783%;--y:54.4904137235116%;--star-size:2px;--delay:-5.8s;--twinkle:3.9000000000000004s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:53.96188565697091%;--y:68.31483350151362%;--star-size:1.6px;--delay:-1.6s;--twinkle:5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:61.28385155466399%;--y:82.13925327951564%;--star-size:2px;--delay:-3.3s;--twinkle:3.4000000000000004s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:68.60581745235707%;--y:95.96367305751765%;--star-size:1.6px;--delay:-5s;--twinkle:4.5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:75.92778335005015%;--y:9.788092835519677%;--star-size:2px;--delay:-0.8s;--twinkle:5.6s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:83.24974924774322%;--y:23.612512613521695%;--star-size:1.6px;--delay:-2.5s;--twinkle:4s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:90.5717151454363%;--y:37.43693239152371%;--star-size:2px;--delay:-4.2s;--twinkle:5.1s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:97.89368104312938%;--y:51.26135216952573%;--star-size:1.6px;--delay:-0s;--twinkle:3.5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:5.2156469408224675%;--y:65.08577194752775%;--star-size:2px;--delay:-1.7s;--twinkle:4.6s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:12.537612838515546%;--y:78.91019172552977%;--star-size:1.6px;--delay:-3.4s;--twinkle:5.7s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:19.859578736208626%;--y:92.73461150353178%;--star-size:2px;--delay:-5.1s;--twinkle:4.1000000000000005s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:27.181544633901705%;--y:6.559031281533804%;--star-size:1.6px;--delay:-0.9s;--twinkle:5.2s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:34.503510531594785%;--y:20.383451059535822%;--star-size:2px;--delay:-2.6s;--twinkle:3.6s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:41.82547642928786%;--y:34.20787083753784%;--star-size:1.6px;--delay:-4.3s;--twinkle:4.7s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:49.147442326980936%;--y:48.03229061553986%;--star-size:2px;--delay:-0.1s;--twinkle:5.800000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:56.46940822467402%;--y:61.856710393541874%;--star-size:1.6px;--delay:-1.8s;--twinkle:4.2s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:63.791374122367095%;--y:75.6811301715439%;--star-size:2px;--delay:-3.5s;--twinkle:5.300000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:71.11334002006018%;--y:89.50554994954591%;--star-size:1.6px;--delay:-5.2s;--twinkle:3.7s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:78.43530591775325%;--y:3.3299697275479314%;--star-size:2px;--delay:-1s;--twinkle:4.800000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:85.75727181544633%;--y:17.15438950554995%;--star-size:1.6px;--delay:-2.7s;--twinkle:3.2s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:93.0792377131394%;--y:30.978809283551968%;--star-size:2px;--delay:-4.4s;--twinkle:4.300000000000001s\" aria-hidden=\"true\"></i><i class=\"galaxy-star mid\" style=\"--x:0.40120361083249745%;--y:44.803229061553985%;--star-size:1.6px;--delay:-0.2s;--twinkle:5.4s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:7.723169508525576%;--y:58.627648839556%;--star-size:2px;--delay:-1.9s;--twinkle:3.7s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:15.045135406218655%;--y:72.45206861755803%;--star-size:2.45px;--delay:-3.6s;--twinkle:5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:22.367101303911735%;--y:86.27648839556004%;--star-size:2.9px;--delay:-5.3s;--twinkle:2.7s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:29.689067201604814%;--y:0.10090817356205853%;--star-size:2px;--delay:-1.1s;--twinkle:4s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:37.01103309929789%;--y:13.925327951564077%;--star-size:2.45px;--delay:-2.8s;--twinkle:5.3s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:44.33299899699097%;--y:27.749747729566096%;--star-size:2.9px;--delay:-4.5s;--twinkle:3s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:51.65496489468405%;--y:41.57416750756811%;--star-size:2px;--delay:-0.3s;--twinkle:4.3s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:58.976930792377125%;--y:55.39858728557013%;--star-size:2.45px;--delay:-2s;--twinkle:5.6s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:66.29889669007021%;--y:69.22300706357215%;--star-size:2.9px;--delay:-3.7s;--twinkle:3.3s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:73.62086258776328%;--y:83.04742684157416%;--star-size:2px;--delay:-5.4s;--twinkle:4.6s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:80.94282848545636%;--y:96.87184661957619%;--star-size:2.45px;--delay:-1.2s;--twinkle:5.9s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:88.26479438314944%;--y:10.696266397578203%;--star-size:2.9px;--delay:-2.9s;--twinkle:3.6s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:95.58676028084253%;--y:24.52068617558022%;--star-size:2px;--delay:-4.6s;--twinkle:4.9s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:2.9087261785356064%;--y:38.34510595358224%;--star-size:2.45px;--delay:-0.4s;--twinkle:2.6s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:10.230692076228685%;--y:52.16952573158426%;--star-size:2.9px;--delay:-2.1s;--twinkle:3.9s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:17.552657973921765%;--y:65.99394550958628%;--star-size:2px;--delay:-3.8s;--twinkle:5.2s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:24.874623871614844%;--y:79.81836528758829%;--star-size:2.45px;--delay:-5.5s;--twinkle:2.9s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:32.19658976930792%;--y:93.64278506559032%;--star-size:2.9px;--delay:-1.3s;--twinkle:4.2s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:39.518555667001%;--y:7.467204843592331%;--star-size:2px;--delay:-3s;--twinkle:5.5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:46.84052156469408%;--y:21.291624621594348%;--star-size:2.45px;--delay:-4.7s;--twinkle:3.2s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:54.162487462387155%;--y:35.11604439959637%;--star-size:2.9px;--delay:-0.5s;--twinkle:4.5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:61.48445336008024%;--y:48.940464177598386%;--star-size:2px;--delay:-2.2s;--twinkle:5.8s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:68.80641925777331%;--y:62.7648839556004%;--star-size:2.45px;--delay:-3.9s;--twinkle:3.5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:76.12838515546639%;--y:76.58930373360242%;--star-size:2.9px;--delay:-5.6s;--twinkle:4.8s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:83.45035105315948%;--y:90.41372351160445%;--star-size:2px;--delay:-1.4s;--twinkle:2.5s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:90.77231695085256%;--y:4.238143289606458%;--star-size:2.45px;--delay:-3.1s;--twinkle:3.8s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:98.09428284854563%;--y:18.062563067608476%;--star-size:2.9px;--delay:-4.8s;--twinkle:5.1s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:5.416248746238716%;--y:31.886982845610493%;--star-size:2px;--delay:-0.6s;--twinkle:2.8s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:12.738214643931794%;--y:45.711402623612514%;--star-size:2.45px;--delay:-2.3s;--twinkle:4.1s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:20.060180541624874%;--y:59.53582240161453%;--star-size:2.9px;--delay:-4s;--twinkle:5.4s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:27.382146439317953%;--y:73.36024217961655%;--star-size:2px;--delay:-5.7s;--twinkle:3.1s\" aria-hidden=\"true\"></i><i class=\"galaxy-star hero\" style=\"--x:34.70411233701103%;--y:87.18466195761856%;--star-size:2.45px;--delay:-1.5s;--twinkle:4.4s\" aria-hidden=\"true\"></i>";
  const planets = [
    { name:'Founder OS', route:'prince-os', summary:'Your founder command centre.', orbit:1, angle:0, tone:'gold', size:24 },
    { name:'Engineering Memory', route:'engineering', summary:'Architecture, decisions and technical continuity.', orbit:1, angle:180, tone:'cyan', size:22 },
    { name:'LUMEN · Keepsakes', route:'lumen', summary:'A quiet garden for moments worth keeping.', orbit:2, angle:90, tone:'pearl', size:20 },
    { name:'Little Universe', route:'little-universe', summary:'Friendship, gratitude and shared memories.', orbit:2, angle:270, tone:'rose', size:20 },
    { name:'Idea Laboratory', route:'lab', summary:'Explore ideas, experiments and new possibilities.', orbit:3, angle:0, tone:'emerald', size:19 },
    { name:'Time Machine', route:'timeline', summary:'Revisit milestones and the story so far.', orbit:3, angle:140, tone:'violet', size:19 },
    { name:'Legacy Vault', route:'vault', summary:'Keep important words and archives safe.', orbit:3, angle:255, tone:'copper', size:19 },
  ];
  const orbitNodes = [1,2,3].map(level => {
    const entries = planets.filter(p=>p.orbit===level).map(p=>`<a class="galaxy-planet ${p.tone} ${Math.sin(p.angle*Math.PI/180)>=0?'label-right':'label-left'}" href="#/${p.route}" aria-label="Open ${p.name}" style="--planet-size:${p.size}px;--orbit-duration:${[65,95,130][level-1]}s;left:${50 + 50*Math.sin(p.angle*Math.PI/180)}%;top:${50 - 50*Math.cos(p.angle*Math.PI/180)}%">
      <span class="galaxy-planet-counter"><span class="galaxy-planet-core"></span><span class="galaxy-planet-name">${p.name}</span><span class="galaxy-tooltip"><strong>${p.name}</strong><small>${p.summary}</small><em>Click to open →</em></span></span>
    </a>`).join('');
    return `<div class="galaxy-orbit orbit-${level}" style="--orbit-duration:${[65,95,130][level-1]}s" aria-label="Orbit ${level}">${entries}</div>`;
  }).join('');
  return `<section class="orbital-galaxy" aria-label="Agora Zion interactive orbital workspace navigation" data-galaxy-zoom="1" data-galaxy-speed="1">
    <div class="galaxy-nebula" aria-hidden="true"></div><div class="galaxy-starfield" aria-hidden="true">${stars}</div>
    <div class="galaxy-controls" aria-label="Galaxy controls">
      <button type="button" data-action="galaxy-pause" aria-pressed="false" title="Pause or resume orbit motion">Ⅱ <span>Pause</span></button>
      <button type="button" data-action="galaxy-speed" title="Change orbit speed">1× <span>Speed</span></button>
      <span class="galaxy-control-divider" aria-hidden="true"></span>
      <button type="button" data-action="galaxy-zoom-out" title="Zoom out">−</button>
      <button type="button" data-action="galaxy-zoom-in" title="Zoom in">+</button>
      <button type="button" data-action="galaxy-reset" title="Reset galaxy view">↺ <span>Reset</span></button>
    </div>
    <div class="galaxy-system">
      ${orbitNodes}
      <a class="galaxy-sun" href="#/universe" aria-label="Enter The Universe">
        <span class="galaxy-sun-label">AZ</span><span class="galaxy-sun-hover">THE UNIVERSE · ENTER</span>
      </a>
    </div>
    <div class="galaxy-drag-hint" aria-live="polite">Drag an empty orbit to turn it · use + / − to zoom</div>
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
    '<canvas aria-label="Interactive 3D project galaxy. Drag planets to move them, drag empty space to turn the galaxy, and tap a planet to open its project." role="application" tabindex="0"></canvas>' +
    '</div><div class="project-roster"><div class="roster-head"><h2>Your constellation</h2><p>Open any world to see its story.</p></div>' +
    '<div class="roster-scroll" id="roster-scroll">' + roster + '</div>' +
    '<div class="roster-footer">' + list.length + ' of ' + state.projects.length + ' worlds &nbsp; · &nbsp; Yours to shape</div></div></section>' +
    '<p class="universe-hint">✦ &nbsp; Your seed constellation includes selected projects from your journey. Add, edit or remove anything.</p>';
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
 return `${sectionTop('THE TIME MACHINE','The story so far.','Not just the finished things. The beginnings, lessons, breakthroughs and brave attempts.',`<button class="primary-btn" data-action="new-milestone">＋ &nbsp; Capture a moment</button>`)}<section class="timeline-body">${milestones.map(m=>`<article class="timeline-item"><time class="timeline-date">${e(shortDate(m.date))}</time><div class="timeline-center" style="--marker:${orbitColor(m.category)}"><span></span></div><div class="timeline-card">${tag(m.category)}<h3>${e(m.title)}</h3><p>${e(m.description)}</p><div class="timeline-actions">${m.projectId&&state.projects.find(p=>p.id===m.projectId)?`<button class="ghost-btn" type="button" data-action="project-detail" data-id="${e(m.projectId)}">↗ See linked project</button>`:'<span></span>'}<span class="mini-actions"><button class="ghost-btn" data-action="edit-milestone" data-id="${e(m.id)}" aria-label="Edit ${e(m.title)}">Edit</button></span></div></div></article>`).join('')||emptyState('◷','Every story begins somewhere','Save your first milestone — even a small one counts.')}</section>`;
}
function renderLab() {
  return `${sectionTop('THE IDEA LABORATORY','Where “what if” lives.','Every extraordinary thing begins as a thought somebody decided to take seriously.',`<button class="primary-btn" data-action="new-idea">＋ &nbsp; Catch an idea</button>`)}<p class="lab-stats">${state.ideas.length} ideas collected &nbsp;·&nbsp; ${state.ideas.filter(i=>i.stage==='building').length} in motion &nbsp;·&nbsp; ${state.ideas.filter(i=>i.stage==='shipped').length} made real</p><section class="kanban" aria-label="Idea stages">${IDEA_STAGES.map(stage=>{const items=state.ideas.filter(i=>i.stage===stage.id);return `<div class="kanban-column"><div class="kanban-column-head"><span class="stage-icon">${stage.glyph}</span><div><h2>${e(stage.label)}</h2><p>${e(stage.blurb)}</p></div><span class="stage-count">${items.length}</span></div>${items.map(ideaCard).join('')||`<p class="empty-column">A little room for a new beginning.</p>`}<button class="add-dashed" data-action="new-idea" data-stage="${stage.id}">＋ &nbsp; Add an idea</button></div>`}).join('')}</section>`;
}
function ideaCard(i) {return `<article class="idea-card"><span class="idea-tag">${e(i.tag||'Uncategorized')}</span><h3>${e(i.title)}</h3><p>${e(i.description)}</p><div class="idea-card-foot"><span>${e(i.source||'From you')}</span><button class="ghost-btn" data-action="edit-idea" data-id="${e(i.id)}">Open ↗</button></div></article>`;}
function renderVault() {
  const letters=[...state.letters].sort((a,b)=>b.date.localeCompare(a.date));
  return `${sectionTop('THE LEGACY VAULT','Words that outlast today.','Letters to your future self, private reflections, and a few things you never want to forget.',`<button class="primary-btn" data-action="new-letter">＋ &nbsp; Write a letter</button>`)}<div class="vault-hero"><div><div class="eyebrow">YOUR OWN TIME CAPSULE</div><h2>One day, you'll be glad you wrote it down.</h2><p>Write something for the person you'll be next month, next year, or in another chapter. Future-dated letters stay concealed in this app until their opening day.</p></div><div class="vault-art" aria-hidden="true"><span class="vault-orbit"></span><span class="vault-envelope">✉</span><span class="vault-star">✧</span></div></div><div class="heading-inline"><h2>In your keeping</h2><small>${letters.length} ${letters.length===1?'letter':'letters'}</small></div><section class="vault-grid">${letters.map(l=>{const unlocked=isUnlocked(l);return `<button type="button" class="letter-card" data-action="read-letter" data-id="${e(l.id)}"><span class="letter-icon">${unlocked?'✉':'♙'}</span><h3>${e(l.title)}</h3><p>${unlocked?e((l.from||'From you')+' · '+shortDate(l.date)):'A message waiting for '+e(shortDate(l.unlockAt))}</p><span class="letter-meta">${unlocked?'✧ &nbsp; READY TO READ':'◷ &nbsp; SEALED UNTIL '+e(shortDate(l.unlockAt).toUpperCase())} <span aria-hidden="true">↗</span></span></button>`}).join('')||emptyState('✉','A letter is a beginning','Write something you would love to rediscover later.')}</section><div class="privacy-note"><span aria-hidden="true">ⓘ</span><span><strong>Privacy matters.</strong> Letters are stored only in this browser, not sent to us. They are not encrypted: anyone with access to this browser profile can potentially read local data. Use Export backup to preserve them before clearing your browser or switching devices.</span></div>`;
}
function gitRepo(r) {return `<div class="github-repo"><div><strong>${e(r.name)}</strong><p>${e(r.description||'Public repository')}</p></div>${r.url?external(r.url,'View ↗'):''}</div>`;}
function renderSettings() {
 const git = state.github;
 return `${sectionTop('MAKE IT YOURS','Make Agora Zion yours.','One place to shape your experience and protect your work. Change the details, keep the memories.')}
 <div class="settings-grid"><section class="surface-card settings-card"><h2>Your identity</h2><p>This is your space. Name it the way you want it to feel.</p><form id="profile-form" class="form-stack"><label class="field-label">What should Agora Zion call you?<input class="input" name="name" maxlength="60" value="${e(state.profile.name)}" required></label><label class="field-label">Public GitHub username<input class="input" name="github" maxlength="39" pattern="[A-Za-z0-9-]+" value="${e(state.profile.github)}" required></label><button class="primary-btn" type="submit">Save preferences ↗</button></form></section>
 <section class="surface-card settings-card theme-settings-card"><h2>Choose your appearance</h2><p>One appearance system across Agora Zion. Choose the original palette, CONTINUUM’s editorial look, or Little Universe’s starry warmth.</p>
 <div class="theme-grid">
  <button type="button" class="theme-choice ${state.profile.theme==='light'?'is-selected':''}" data-action="set-theme" data-theme="light" aria-pressed="${state.profile.theme==='light'}"><span class="theme-preview theme-preview-echo-light"><i></i><i></i><i></i></span><span class="theme-choice-copy"><strong>Agora Light</strong><small>The original Agora Zion palette</small></span>${state.profile.theme==='light'?'<span class="theme-choice-check">✓</span>':''}</button>
  <button type="button" class="theme-choice ${state.profile.theme==='dark'?'is-selected':''}" data-action="set-theme" data-theme="dark" aria-pressed="${state.profile.theme==='dark'}"><span class="theme-preview theme-preview-echo-dark"><i></i><i></i><i></i></span><span class="theme-choice-copy"><strong>Agora Night</strong><small>The original Agora Zion night palette</small></span>${state.profile.theme==='dark'?'<span class="theme-choice-check">✓</span>':''}</button>
  <button type="button" class="theme-choice ${state.profile.theme==='continuum-light'?'is-selected':''}" data-action="set-theme" data-theme="continuum-light" aria-pressed="${state.profile.theme==='continuum-light'}"><span class="theme-preview theme-preview-continuum-light"><i></i><i></i><i></i></span><span class="theme-choice-copy"><strong>CONTINUUM Light</strong><small>Soft green editorial palette</small></span>${state.profile.theme==='continuum-light'?'<span class="theme-choice-check">✓</span>':''}</button>
  <button type="button" class="theme-choice ${state.profile.theme==='continuum-dark'?'is-selected':''}" data-action="set-theme" data-theme="continuum-dark" aria-pressed="${state.profile.theme==='continuum-dark'}"><span class="theme-preview theme-preview-continuum-dark"><i></i><i></i><i></i></span><span class="theme-choice-copy"><strong>CONTINUUM Dark</strong><small>Deep forest appearance</small></span>${state.profile.theme==='continuum-dark'?'<span class="theme-choice-check">✓</span>':''}</button>
  <button type="button" class="theme-choice ${state.profile.theme==='little-universe-light'?'is-selected':''}" data-action="set-theme" data-theme="little-universe-light" aria-pressed="${state.profile.theme==='little-universe-light'}"><span class="theme-preview theme-preview-little-universe-light"><i></i><i></i><i></i></span><span class="theme-choice-copy"><strong>Little Universe Daylight</strong><small>Warm cream, navy ink and antique gold</small></span>${state.profile.theme==='little-universe-light'?'<span class="theme-choice-check">✓</span>':''}</button>
  <button type="button" class="theme-choice ${state.profile.theme==='little-universe-dark'?'is-selected':''}" data-action="set-theme" data-theme="little-universe-dark" aria-pressed="${state.profile.theme==='little-universe-dark'}"><span class="theme-preview theme-preview-little-universe-dark"><i></i><i></i><i></i></span><span class="theme-choice-copy"><strong>Little Universe Midnight</strong><small>Deep navy, soft parchment and starlight gold</small></span>${state.profile.theme==='little-universe-dark'?'<span class="theme-choice-check">✓</span>':''}</button>
 </div>
 <div class="setting-option"><span><strong>Reduce motion</strong><small>Quieter transitions and a still constellation</small></span><input id="motion-toggle" class="toggle" type="checkbox" role="switch" aria-label="Reduce motion" ${state.profile.reducedMotion?'checked':''}></div>
 <div class="setting-option"><span><strong>Install this app</strong><small>Works offline after your first visit</small></span><button class="outline-btn" data-action="install-app" id="install-btn">Install ↗</button></div>
 </section>
 <section class="surface-card settings-card"><h2>Take your world with you</h2><p>Your journal, letters and projects are yours. A backup keeps them safe when you change browsers or devices.</p><div class="settings-actions"><button type="button" class="primary-btn" data-action="export">↓ &nbsp; Export your universe</button><button type="button" class="outline-btn" data-action="import">↑ &nbsp; Restore backup</button></div><p class="settings-note">JSON backup includes your locally stored information. Keep exported files somewhere private.</p><div class="thin-line"></div><button class="danger-btn" data-action="reset">Reset this device's data</button><input type="file" id="import-input" accept=".json,application/json" hidden></section>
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
function projectEditor(id = null) {
 const p=state.projects.find(x=>x.id===id)||{};
 openModal(id?'Edit your project':'A new world',id?'Change the details of this world.':'Every project begins with a name.',`<form id="project-form" class="form-stack"><input type="hidden" name="id" value="${e(id||'')}"><label class="field-label">Project name<input class="input" name="name" maxlength="100" value="${e(p.name||'')}" placeholder="Your brilliant idea" required autofocus></label><label class="field-label">What is it about?<textarea class="input" name="description" maxlength="2000" placeholder="What does this project hope to become?">${e(p.description||'')}</textarea></label><div class="two-fields"><label class="field-label">Category<select class="input" name="category">${categoryOptions(p.category||'creative')}</select></label><label class="field-label">Current phase<select class="input" name="status">${statusOptions(p.status||'Exploring')}</select></label></div><label class="field-label">Project link (optional)<input class="input" name="url" type="url" placeholder="https://" value="${e(p.url||'')}"></label><label class="field-label">Year begun<input class="input" name="year" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" value="${e(p.year||String(new Date().getFullYear()))}" required></label><label style="display:flex;gap:10px;align-items:center;font-size:12px;color:var(--soft-ink)"><input name="featured" type="checkbox" ${p.featured?'checked':''}> Feature on my overview</label><div class="modal-actions">${id?`<button class="danger-btn" type="button" data-action="delete-project" data-id="${e(id)}">Delete</button>`:''}<button class="outline-btn" type="button" data-action="close-modal">Cancel</button><button class="primary-btn" type="submit">${id?'Save changes':'Add to universe'} ↗</button></div></form>`);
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
 const form=event.target;if(!form.id)return;event.preventDefault();const d=formData(form);
 if(form.id==='intention-form'){const text=(d.intention||'').trim();if(!text)return;state.intentions[todayISO()]=text;save();render();toast('Your next step is saved. You’ve got this.');return;}
 if(form.id==='profile-form'){state.profile.name=d.name.trim();state.profile.github=d.github.trim();save();render();toast('This space feels a little more like you.');return;}
 if(form.id==='tool-form'){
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
 if(form.id==='project-form'){
   const name=d.name?.trim(), year=d.year;if(!name||!/^[0-9]{4}$/.test(year))return;
   const url=d.url?.trim()||'';if(url && !safeUrl(url)){toast('Please use a full http:// or https:// link.','error');return;}
   const existing=state.projects.find(p=>p.id===d.id);
   const item={...(existing||{}),id:d.id||uniqueId(),name,description:d.description||'',category:d.category,status:d.status,url:safeUrl(url),year,featured:d.featured==='on'};
   state.projects=d.id?state.projects.map(p=>p.id===d.id?item:p):[...state.projects,item];save();closeModal();render();toast(d.id?'Project updated.':'A new star joined your universe.');return;
 }
 if(form.id==='milestone-form'){
   const item={id:d.id||uniqueId(),title:d.title.trim(),date:d.date,description:d.description||'',category:d.category,projectId:d.projectId||'',createdBy:'you'};
   state.milestones=d.id?state.milestones.map(m=>m.id===d.id?item:m):[...state.milestones,item];save();closeModal();render();toast('A moment worth remembering, kept.');return;
 }
 if(form.id==='idea-form'){
   const item={id:d.id||uniqueId(),title:d.title.trim(),description:d.description||'',stage:d.stage,tag:d.tag||'',source:'From you'};
   state.ideas=d.id?state.ideas.map(i=>i.id===d.id?item:i):[...state.ideas,item];save();closeModal();render();toast('Good ideas deserve a home.');return;
 }
 if(form.id==='letter-form'){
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
 const data=JSON.stringify({ ...state, exportedAt:new Date().toISOString(), format:'Project Echo portable backup' },null,2);
 const blob=new Blob([data],{type:'application/json'});const url=URL.createObjectURL(blob);
 const a=document.createElement('a');a.href=url;a.download=`echo-backup-${todayISO()}.json`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 toast('Your universe is in the downloaded backup.');
}
async function importBackup(file){
 if(!file)return;
 try{
   if(file.size>5_000_000)throw new Error('The backup exceeds the 5 MB safety limit.');
   const next=normalizeState(JSON.parse(await file.text()));
   if(!window.confirm('Restore this backup? It will replace all Echo data currently saved in this browser. Export your current data first if you want to keep it.'))return;
   state=next;save();render();toast('Your universe has been restored.');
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
 const target=event.target.closest('[data-action]');if(!target)return;
 const a=target.dataset.action,id=target.dataset.id;
 if(['connect-github','install-github-app','refresh-github','logout-github'].includes(a)){handleConnectAction(a,toast,main).catch(error=>toast(error.message||'Echo Connect could not complete that action.','error'));return;}
 if(a==='retry-prince-ai'){retryPrinceAI();return;}
 if(a==='set-theme'){
   const next=target.dataset.theme;
   if(['light','dark','continuum-light','continuum-dark','little-universe-light','little-universe-dark'].includes(next)){
     state.profile.theme=next;save();render();
     toast('Appearance updated.');
   }
   return;
 }
 if(a==='close-modal')closeModal();
 if(a.startsWith('galaxy-')){
   const galaxy=document.querySelector('.orbital-galaxy');if(!galaxy)return;
   if(a==='galaxy-pause'){
     const paused=galaxy.classList.toggle('is-paused');
     target.setAttribute('aria-pressed',String(paused));
     target.innerHTML=paused?'▶ <span>Resume</span>':'Ⅱ <span>Pause</span>';
   }
   if(a==='galaxy-speed'){
     const speeds=[0.5,1,1.5,2],current=Number(galaxy.dataset.galaxySpeed)||1,next=speeds[(speeds.indexOf(current)+1)%speeds.length];
     galaxy.dataset.galaxySpeed=String(next);
     galaxy.querySelectorAll('.galaxy-orbit').forEach((orbit,index)=>orbit.style.animationDuration=( [65,95,130][index]/next)+'s');
     target.innerHTML=next+'× <span>Speed</span>';
   }
   if(a==='galaxy-zoom-in'||a==='galaxy-zoom-out'){
     const current=Number(galaxy.dataset.galaxyZoom)||1,next=Math.max(.75,Math.min(1.35,+(current+(a==='galaxy-zoom-in'?.1:-.1)).toFixed(2)));
     galaxy.dataset.galaxyZoom=String(next);galaxy.querySelector('.galaxy-system').style.setProperty('--galaxy-zoom',next);
   }
   if(a==='galaxy-reset'){
     galaxy.classList.remove('is-paused');
     galaxy.dataset.galaxyZoom='1';galaxy.dataset.galaxySpeed='1';
     galaxy.querySelector('.galaxy-system').style.setProperty('--galaxy-zoom','1');
     galaxy.querySelectorAll('.galaxy-orbit').forEach((orbit,index)=>{orbit.classList.remove('is-manual');orbit.style.transform='';orbit.style.animationDuration=[65,95,130][index]+'s';});
     const pause=galaxy.querySelector('[data-action="galaxy-pause"]');pause?.setAttribute('aria-pressed','false');if(pause)pause.innerHTML='Ⅱ <span>Pause</span>';
     const speed=galaxy.querySelector('[data-action="galaxy-speed"]');if(speed)speed.innerHTML='1× <span>Speed</span>';
   }
   return;
 }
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
 if(event.target.id==='motion-toggle'){state.profile.reducedMotion=event.target.checked;save();render();}
 if(event.target.id==='import-input'){importBackup(event.target.files?.[0]);event.target.value='';}
}
function handleInput(event) {if(event.target.id==='universe-search'){universeSearch=event.target.value;updateUniverseSearch();}if(event.target.id==='tool-search'){toolSearch=event.target.value;updateToolDirectory();}if(event.target.id==='connect-repo-search'){updateConnectRepoSearch(main,event.target.value);}}
function init(){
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
  if(event.data?.type==='echo:lumen-resize'){
   const height=Number(event.data.height);
   if(Number.isFinite(height))frame.style.height=`${Math.min(8000,Math.max(900,Math.ceil(height)))}px`;
  }
  if(event.data?.type==='agora:workspace-ready'){
   frame.dataset.workspaceReady='true';
   frame.contentWindow?.postMessage({
    type:'agora:theme',
    theme:state.profile.theme,
    tokens:echoThemeTokens(),
   },location.origin);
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
