import { registerWorkspaceContextProvider, refreshWorkspaceContext, publishWorkspaceActivity } from '../../src/workspace-bridge.js';
import {
  parseRepository, projectId, dateOf, relativeDate, compactNumber,
  analyzeProject, languageBreakdown, activityDays, folderOverview,
  createCapsule, workspaceStats, makeHandover, createArchive, importArchive
} from "./core.js";
import { fetchPublicRepository } from "./github.js";
import { loadWorkspace, saveWorkspace } from "./storage.js";
import { applyEchoTheme, isEchoTheme } from "./theme.js";

const state = loadWorkspace();
registerWorkspaceContextProvider(() => ({
  searchEntries: state.projects.flatMap(project => [
    { key: 'project:' + project.id, title: project.name, subtitle: project.fullName || project.description || 'CONTINUUM project', keywords: [project.description, project.notes?.vision, project.notes?.decisions, project.notes?.next, project.notes?.risks].filter(Boolean).join(' '), kind: 'repository' },
    ...(project.capsules || []).map(capsule => ({ key: 'capsule:' + project.id + ':' + capsule.id, title: capsule.title, subtitle: 'Time capsule · ' + project.name, kind: 'document' }))
  ]),
  aiContext: state.projects.map(project => [
    'Project: ' + (project.name || project.fullName || 'Untitled'),
    'Repository: ' + (project.fullName || 'Not linked'),
    'Description: ' + (project.description || ''),
    'Vision: ' + (project.notes?.vision || ''),
    'Decisions: ' + (project.notes?.decisions || ''),
    'Next: ' + (project.notes?.next || ''),
    'Risks: ' + (project.notes?.risks || '')
  ].join('\n')).join('\n\n').slice(0, 6000)
}));
const embedParams = new URLSearchParams(location.search);
const initialEmbeddedTheme = embedParams.get("theme");
if (embedParams.has("embed") && isEchoTheme(initialEmbeddedTheme)) window.__agoraTheme = initialEmbeddedTheme;
const VIEWS = ["overview", "projects", "timeline", "architecture", "vault", "handover"];
let currentView = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "overview";
let busy = false;
let projectFilter = "";
let timelineFilter = "";
let architectureFilter = "";
let timelineAll = true;
let toastTimer;

const el = id => document.getElementById(id);
const escape = value => String(value == null ? "" : value).replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[c]);
const currentProject = () => state.projects.find(p => p.id === state.selectedId) || state.projects[0] || null;
const realProjects = () => state.projects.filter(p => !p.demo);
const svg = (paths, size = 18) => '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths + "</svg>";
const icons = {
  arrow: svg('<path d="M5 12h14m-6-6 6 6-6 6"/>'),
  up: svg('<path d="M7 17 17 7M7 7h10v10"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  git: svg('<circle cx="6" cy="3" r="2"/><path d="M6 5v12"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="6" r="2"/><path d="M18 8a6 6 0 0 1-6 6H6"/>'),
  folder: svg('<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10H3z"/>'),
  archive: svg('<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v12h14V8M10 13h4"/>'),
  code: svg('<path d="m8 8-4 4 4 4m8-8 4 4-4 4m-3-12-2 16"/>'),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  check: svg('<path d="m5 12 4 4L19 6"/>'),
  alert: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 4h.01"/>'),
  copy: svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
  download: svg('<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>'),
  shield: svg('<path d="M12 22S4 18 4 11V5l8-3 8 3v6c0 7-8 11-8 11Z"/><path d="m9 12 2 2 4-4"/>'),
  heart: svg('<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 1 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>'),
  refresh: svg('<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6 9a7 7 0 0 1 12-2l2 5M4 12l2 5a7 7 0 0 0 12-2"/>'),
  file: svg('<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/>')
};

function notify(message, kind = "success") {
  clearTimeout(toastTimer);
  const region = el("toastRegion");
  region.innerHTML = '<div class="toast ' + (kind === "error" ? "toast-error" : "") + '">' +
    (kind === "error" ? icons.alert : icons.check) + '<span>' + escape(message) + '</span></div>';
  toastTimer = setTimeout(() => { region.innerHTML = ""; }, 5600);
}
function persist() {
  const saved = saveWorkspace(state);
  refreshWorkspaceContext();
  if (saved) publishWorkspaceActivity();
  if (!saved) notify("Browser storage is unavailable or full. Export a backup to keep your changes.", "error");
  return saved;
}
function chooseProject(id) {
  if (!state.projects.some(p => p.id === id)) return;
  state.selectedId = id;
  persist();
  render();
}
function showView(view) {
  if (!VIEWS.includes(view)) return;
  currentView = view;
  location.hash = view;
  projectFilter = ""; timelineFilter = ""; architectureFilter = "";
  document.body.classList.remove("menu-open");
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function openModal(id) {
  const dialog = el(id);
  if (dialog && !dialog.open) dialog.showModal();
}
function closeDialogs() {
  document.querySelectorAll("dialog[open]").forEach(dialog => dialog.close());
}
function badge(project) {
  return '<span class="tag ' + (project.demo ? "tag-demo" : "tag-live") + '">' +
    (project.demo ? "DEMO DATA" : "PUBLIC GITHUB") + '</span>';
}
function selector() {
  const project = currentProject();
  if (!project) return '<span class="subtle">No projects yet</span>';
  return '<label class="select-wrap"><span>SELECT PROJECT</span><select id="projectSelect" aria-label="Select repository">' +
    state.projects.map(p => '<option value="' + escape(p.id) + '"' + (p.id === project.id ? " selected" : "") + '>' +
      escape(p.fullName) + (p.demo ? " (demo)" : "") + '</option>').join("") + '</select></label>';
}
function sectionTitle(title, detail, action) {
  return '<div class="section-heading"><div><h2>' + title + '</h2>' +
    (detail ? '<p>' + detail + '</p>' : '') + '</div>' + (action || "") + '</div>';
}
function emptyScreen(label, heading, message, action) {
  return '<div class="empty-state"><div class="empty-symbol">∞</div><span class="eyebrow">' + label + '</span><h2>' + heading + '</h2><p>' +
    message + '</p><button type="button" class="btn btn-primary" data-action="' + (action || "add") + '">Connect a repository ' + icons.arrow + '</button></div>';
}
function projectCard(project, compact = false) {
  const count = project.commits?.length || 0;
  const health = analyzeProject(project);
  const title = escape(project.name);
  const description = escape(project.description || "No repository description available.");
  return '<article class="project-card' + (compact ? " project-card-compact" : "") + (state.selectedId === project.id ? " chosen" : "") + '">' +
    '<div class="project-card-top"><span class="project-glyph">' + icons.code + '</span>' + badge(project) + '</div>' +
    '<div class="project-card-main"><span class="project-owner">' + escape(project.fullName.split("/")[0]) + ' /</span>' +
    '<h3>' + title + '</h3><p>' + description + '</p></div>' +
    '<div class="project-card-stats"><span>' + icons.git + ' ' + count + ' recent commits</span>' +
    '<span>' + (health.score == null ? "—" : health.score + "%") + ' signals</span></div>' +
    '<div class="project-card-foot"><span class="project-branch">' + escape(project.branch) + '</span>' +
    '<button type="button" class="link-button" data-action="openProject" data-id="' + escape(project.id) + '">Explore ' + icons.arrow + '</button></div>' +
    '</article>';
}
function heatmap(projects) {
  const days = activityDays(projects, 84);
  const cells = days.map(day => {
    const level = day.count === 0 ? 0 : day.count === 1 ? 1 : day.count < 3 ? 2 : day.count < 5 ? 3 : 4;
    return '<span class="heat-cell heat-' + level + '" title="' + escape(day.date + " · " + day.count + " fetched commits") + '" role="img" aria-label="' +
      escape(day.date + ": " + day.count + " fetched commits") + '"></span>';
  }).join("");
  return '<div class="heatmap-frame"><div class="heatmap-grid" aria-label="Activity from fetched recent commits">' + cells +
    '</div><div class="heatmap-legend"><span>LESS</span><i class="heat-cell heat-0"></i><i class="heat-cell heat-1"></i><i class="heat-cell heat-2"></i><i class="heat-cell heat-3"></i><i class="heat-cell heat-4"></i><span>MORE</span></div></div>';
}
function observations(project) {
  if (!project) return "";
  const signals = analyzeProject(project);
  return '<div class="signal-row"><div class="signal-ring" style="--signal:' + (signals.score || 0) + '"><div><strong>' +
    (signals.score == null ? "—" : signals.score) + '</strong><span>' + (signals.score == null ? "" : "/100") + '</span></div></div>' +
    '<div><h3>' + (signals.score == null ? "Not yet evaluated" : "Continuity signals") + '</h3><p>' +
    (signals.score == null ? "Connect repository files to see which conventions are detectable." :
    signals.detected + " of " + signals.checks.length + " documentation and maintenance conventions detected. A heuristic, not a code-quality grade.") +
    '</p><button type="button" class="text-cta" data-view="architecture">Inspect signals ' + icons.arrow + '</button></div></div>';
}
function demoNotice() {
  if (realProjects().length > 0) return "";
  return '<div class="demo-notice"><span class="demo-spark">✳</span><div><strong>You are exploring a sample workspace.</strong>' +
    '<span>Everything shown in the demo is illustrative, not GitHub evidence. Connect a public repository to begin your own story.</span></div>' +
    '<button class="btn btn-small btn-outline" type="button" data-action="add">Connect GitHub ' + icons.arrow + '</button></div>';
}
function renderOverview() {
  const project = currentProject();
  const stats = workspaceStats(state.projects);
  const shownProjects = realProjects().length ? realProjects() : state.projects;
  return '<div class="overview-page"><section class="hero">' +
    '<div class="hero-copy"><div class="hero-eyebrow"><span class="tiny-star">✳</span> A LIVING RECORD OF YOUR WORK</div>' +
    '<h1>Great work deserves<br><em>a longer memory.</em></h1>' +
    '<p>Every breakthrough, decision and unfinished idea deserves a place to live. Bring your projects together, remember the journey and make the next chapter easier.</p>' +
    '<div class="hero-actions"><button class="btn btn-cream" data-action="add" type="button">Add a project ' + icons.arrow + '</button>' +
    '<button class="hero-link" type="button" data-view="handover">Explore AI handover ' + icons.up + '</button></div>' +
    '<div class="hero-annotation">' + icons.shield + '<span>No AI subscription. No server-side storage. Yours to keep.</span></div></div>' +
    '<div class="hero-art" aria-hidden="true"><div class="hero-orbit orbit-one"></div><div class="hero-orbit orbit-two"></div>' +
    '<div class="hero-core"><span class="hero-infinity">∞</span></div><div class="orbit-label orbit-label-top">IDEAS <span>→</span> IMPACT</div>' +
    '<div class="orbit-label orbit-label-bottom">PAST <span>→</span> NEXT</div><div class="hero-art-caption">THE STORY CONTINUES <span>↗</span></div></div></section>' +
    demoNotice() +
    '<section class="stats-grid">' +
    statCard("Connected repositories", stats.total.toString().padStart(2, "0"), "Real GitHub projects", icons.folder) +
    statCard("Recent commits observed", compactNumber(stats.commits), "Fetched, not lifetime total", icons.git) +
    statCard("Preserved moments", compactNumber(stats.capsules), "Personal time capsules", icons.heart) +
    statCard("Files mapped", compactNumber(stats.files), "From public repo trees", icons.code) +
    '</section>' +
    '<section class="content-section">' +
    sectionTitle("Projects in focus", "The things you are building, and the stories behind them.",
      '<button type="button" class="text-cta" data-view="projects">See all projects ' + icons.arrow + '</button>') +
    (shownProjects.length ? '<div class="project-grid">' + shownProjects.slice(0, 3).map(p => projectCard(p)).join("") +
      '<button class="new-project-card" type="button" data-action="add"><span class="new-icon">' + icons.plus + '</span><strong>Connect another<br>repository</strong><span>Every project has a story worth keeping.</span><span class="new-arrow">' + icons.arrow + '</span></button></div>' :
      emptyScreen("START HERE", "Your first project is one click away.", "Connect a public GitHub repository.")) +
    '</section>' +
    (project ? '<section class="insights-grid"><div class="panel"><div class="panel-top"><div><span class="micro-label">ACTIVITY / RECENT SAMPLE</span><h2>Progress, over time.</h2></div><span class="panel-icon">' + icons.clock + '</span></div>' +
      '<p class="panel-description">A small window into recent development activity across your visible workspace.</p>' +
      heatmap(shownProjects) + '<div class="panel-bottom"><span>Last 12 weeks · fetched commits only</span><button class="text-cta" type="button" data-view="timeline">View timeline ' + icons.arrow + '</button></div></div>' +
      '<div class="panel signal-panel"><div class="panel-top"><div><span class="micro-label">PROJECT HEALTH / HEURISTIC</span><h2>Keep the context.</h2></div><span class="panel-icon">' + icons.shield + '</span></div>' +
      observations(project) + '</div></section>' : "") +
    '<section class="quote-band"><span class="quote-mark">“</span><p>What you build matters.<br><em>Why you built it matters just as much.</em></p><span class="quote-caption">A NOTE FROM CONTINUUM</span></section></div>';
}
function statCard(label, number, detail, symbol) {
  return '<article class="stat-card"><div class="stat-top"><span>' + escape(label) + '</span><span class="stat-icon">' + symbol + '</span></div>' +
    '<div class="stat-number">' + escape(number) + '</div><div class="stat-detail"><span class="small-dot"></span>' + escape(detail) + '</div></article>';
}
function renderProjects() {
  const items = state.projects.filter(p => (p.fullName + " " + p.description).toLowerCase().includes(projectFilter.toLowerCase()));
  return '<div class="page-head"><div><span class="eyebrow">YOUR PROJECT UNIVERSE</span><h1>Everything you are building.</h1><p>One home for every repository, every decision and every next step.</p></div>' +
    '<button class="btn btn-primary" type="button" data-action="add">' + icons.plus + ' Connect repository</button></div>' +
    demoNotice() + '<div class="toolbar"><label class="search-field">' + icons.search +
    '<input id="projectSearch" type="search" placeholder="Find a project..." aria-label="Search projects" value="' + escape(projectFilter) + '"></label>' +
    '<span class="toolbar-count">' + items.length + ' OF ' + state.projects.length + ' PROJECTS</span></div>' +
    (items.length ? '<div class="project-grid project-library">' + items.map(p => projectCard(p, true)).join("") + '</div>' :
      emptyScreen("EMPTY SEARCH", "Nothing matched that search.", "Try another term, or connect a new repository.")) +
    '<div class="recommend-row"><div><span class="micro-label">QUICK CONNECT</span><h3>Pick up where you left off.</h3></div><div class="recommend-chips">' +
    ['TRomeoPrince/CONTINUUM', 'TRomeoPrince/TaskHarbor', 'TRomeoPrince/Virtual_AI-predictor'].map(name =>
      '<button type="button" class="chip" data-action="connect" data-repo="' + escape(name) + '">' + escape(name.split("/")[1]) + ' ' + icons.up + '</button>').join("") +
    '</div></div>';
}
function eventItems() {
  return state.projects.flatMap(p => (p.commits || []).map(commit => ({ ...commit, project: p })))
    .filter(item => (timelineAll || item.project.id === state.selectedId) &&
      (item.message + " " + item.author + " " + item.project.fullName).toLowerCase().includes(timelineFilter.toLowerCase()))
    .sort((a, b) => (new Date(b.date).getTime() || 0) - (new Date(a.date).getTime() || 0));
}
function renderTimeline() {
  const items = eventItems();
  const scope = '<div class="pill-tabs"><button type="button" data-action="timelineScope" data-scope="all" class="' + (timelineAll ? "active" : "") +
    '">All projects</button><button type="button" data-action="timelineScope" data-scope="selected" class="' + (!timelineAll ? "active" : "") +
    '">Selected project</button></div>';
  const groups = new Map();
  for (const item of items.slice(0, 100)) {
    const day = dateOf(item.date);
    if (!groups.has(day)) groups.set(day, []);
    groups.get(day).push(item);
  }
  const feed = [...groups].map(([day, events]) =>
    '<div class="timeline-group"><div class="timeline-date">' + escape(day) + '</div><div class="timeline-events">' +
    events.map(item => '<article class="timeline-event"><span class="timeline-node"></span><div class="event-icon">' + icons.git +
      '</div><div class="event-body"><div class="event-title">' + escape(item.message) + '</div><div class="event-meta"><span>' +
      escape(item.project.fullName) + '</span><span>·</span><span>' + escape(item.author) + '</span><span>·</span><code>' +
      escape(item.sha.slice(0, 8)) + '</code></div></div><span class="event-time">' + escape(relativeDate(item.date)) + '</span>' +
      (item.url?.startsWith("https://github.com/") ? '<a href="' + escape(item.url) + '" target="_blank" rel="noopener noreferrer" class="event-link" aria-label="Open commit on GitHub">' + icons.up + '</a>' : "") +
      '</article>').join("") + '</div></div>').join("");
  return '<div class="page-head"><div><span class="eyebrow">EVERY CHANGE ADDS UP</span><h1>Follow the thread.</h1><p>See how ideas became decisions, experiments and working code.</p></div></div>' +
    demoNotice() + '<div class="toolbar timeline-toolbar">' + scope +
    '<label class="search-field">' + icons.search + '<input type="search" id="timelineSearch" aria-label="Search commit timeline" value="' +
    escape(timelineFilter) + '" placeholder="Search changes..."></label></div>' +
    '<div class="timeline-layout"><section class="timeline-main">' +
    (items.length ? feed : '<div class="blank-panel"><h2>No matching commits.</h2><p>Try a different search or connect a repository with recent activity.</p></div>') +
    '</section><aside class="timeline-aside"><div class="panel aside-panel"><span class="micro-label">ABOUT THIS VIEW</span><h3>A record, not a guess.</h3>' +
    '<p>This timeline uses the latest 100 commits returned by GitHub per repository. Older commits and contributions on other branches may not appear.</p>' +
    '<div class="aside-number">' + items.length + '<span>fetched events in this view</span></div></div>' +
    '<div class="aside-quote">“Some chapters are written in code. Others live in the reasons behind it.”</div></aside></div>';
}
function renderArchitecture() {
  const project = currentProject();
  if (!project) return emptyScreen("REPOSITORY MAP", "Nothing to explore yet.", "Connect a GitHub repository.");
  const health = analyzeProject(project);
  const folders = folderOverview(project);
  const languages = languageBreakdown(project).slice(0, 7);
  const files = (project.files || []).filter(f => f.path.toLowerCase().includes(architectureFilter.toLowerCase())).slice(0, 250);
  return '<div class="page-head"><div><span class="eyebrow">UNDER THE HOOD</span><h1>Understand the shape of it.</h1><p>A readable map of your repository, without digging through every directory.</p></div>' +
    '<div class="head-actions">' + selector() +
    (project.demo ? "" : '<div class="head-action-buttons"><button type="button" class="btn btn-outline" data-action="refresh">' + icons.refresh + ' Sync GitHub</button><button type="button" class="btn btn-quiet danger-button" data-action="remove">Remove</button></div>') + '</div></div>' + demoNotice() +
    '<div class="architecture-grid"><div class="panel architecture-main"><div class="panel-top"><div><span class="micro-label">REPOSITORY TREE</span><h2>Inside ' +
    escape(project.name) + '</h2></div><span class="panel-icon">' + icons.folder + '</span></div>' +
    '<div class="architecture-meta"><span>' + compactNumber(project.files.length) + ' files observed</span><span>' + folders.length + ' top-level areas</span>' +
    (project.treeTruncated ? '<span class="warning-text">Partial GitHub tree</span>' : "") + '</div>' +
    '<div class="folder-grid">' + folders.slice(0, 12).map(folder => '<div class="folder-tile"><span>' + icons.folder + '</span><strong>' +
      escape(folder.name) + '</strong><small>' + folder.count + ' files</small></div>').join("") + '</div>' +
    '<div class="file-section-head"><h3>File explorer</h3><label class="search-field small-search">' + icons.search +
    '<input id="fileSearch" type="search" placeholder="Filter paths..." aria-label="Filter file paths" value="' + escape(architectureFilter) + '"></label></div>' +
    '<div class="file-list">' + (files.length ? files.map(file => '<div class="file-row">' + icons.file + '<span title="' + escape(file.path) + '">' +
      escape(file.path) + '</span><small>' + (file.size ? compactNumber(file.size) + " B" : "—") + '</small></div>').join("") :
      '<div class="no-files">No matching files in this repository snapshot.</div>') + '</div>' +
    '<p class="footnote">Showing up to 250 matching paths. Files are listed from the fetched public GitHub tree, not your local machine.</p></div>' +
    '<div class="architecture-side"><div class="panel"><span class="micro-label">LANGUAGE FOOTPRINT</span><h2>What it is made of.</h2>' +
    (languages.length ? '<div class="language-list">' + languages.map((lang, index) =>
      '<div class="language-item"><div><span class="lang-name"><i class="lang-dot lang-' + index % 5 + '"></i>' + escape(lang.name) +
      '</span><strong>' + lang.percentage + '%</strong></div><div class="lang-bar"><span class="lang-fill lang-fill-' +
      index % 5 + '" style="width:' + lang.percentage + '%"></span></div></div>').join("") + '</div>' :
      '<p class="muted-copy">GitHub language data was not available.</p>') + '</div>' +
    '<div class="panel"><span class="micro-label">CONTINUITY CHECKLIST</span><h2>Signals worth keeping.</h2>' +
    '<div class="health-line"><strong>' + (health.score == null ? "—" : health.score + "/100") + '</strong><span>Heuristic readiness</span></div>' +
    '<div class="check-list">' + health.checks.map(check => '<div class="check-item ' + (check.ok ? "is-ok" : "is-missing") +
      '"><span class="check-icon">' + (check.ok ? icons.check : icons.plus) + '</span><div><strong>' +
      escape(check.name) + '</strong><small>' + escape(check.detail) + '</small></div></div>').join("") + '</div>' +
    '<p class="footnote">These are file-presence signals, not guarantees of code quality, coverage or deployment safety.</p></div>' +
    '<button class="aside-action" type="button" data-view="handover"><span>' + icons.archive + '</span><strong>Turn this into a handover</strong>' + icons.arrow + '</button></div></div>';
}
function capsuleCard(capsule) {
  return '<article class="capsule-card"><div class="capsule-top"><span class="capsule-spark">✳</span><span>' +
    escape(dateOf(capsule.createdAt)) + '</span></div><h3>' + escape(capsule.title) + '</h3><p>' +
    escape(capsule.message || "A moment preserved without a note.") + '</p><div class="capsule-bottom"><span>COMMIT ' +
    escape((capsule.commit || "unknown").slice(0, 8)) + '</span><span>' + (capsule.metrics?.observedFiles || 0) + ' files observed</span></div></article>';
}
function notesForm(project) {
  const notes = project.notes || {};
  const fields = [
    ["vision", "Purpose & vision", "What problem are you solving? Who is this for?", "What this project is really about..."],
    ["decisions", "Decisions that matter", "Architecture choices, trade-offs, things a new developer must not undo.", "We chose this approach because..."],
    ["next", "Next actions", "The work you want the next developer or AI to prioritize.", "The next important thing to do is..."],
    ["risks", "Risks & blockers", "Known issues, production caveats and things still unverified.", "Be careful about..."]
  ];
  return '<form id="notesForm"><div class="notes-grid">' + fields.map(([key, title, hint, placeholder]) =>
    '<label class="note-field"><span class="note-title">' + title + '</span><span class="note-hint">' + hint +
    '</span><textarea id="note-' + key + '" maxlength="12000" rows="5" placeholder="' + placeholder + '">' +
    escape(notes[key] || "") + '</textarea></label>').join("") +
    '</div><div class="notes-actions"><span>' + icons.shield + ' Stored only on this device, unless you export an archive.</span>' +
    '<button class="btn btn-primary" type="submit">Save project memory ' + icons.arrow + '</button></div></form>';
}
function renderVault() {
  const project = currentProject();
  if (!project) return emptyScreen("TIME CAPSULE", "A story needs a beginning.", "Connect a project to preserve its milestones.");
  const capsules = [...(project.capsules || [])].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  return '<div class="page-head"><div><span class="eyebrow">THE HUMAN SIDE OF SOFTWARE</span><h1>Keep what code cannot.</h1>' +
    '<p>Write down the decisions, breakthroughs and hard-won lessons that should survive every handover.</p></div>' + selector() + '</div>' + demoNotice() +
    '<div class="vault-banner"><div class="vault-art">✳</div><div><span class="micro-label">A MESSAGE TO FUTURE YOU</span>' +
    '<h2>One day, you will look back at today.</h2><p>Freeze the moment. What did you learn? What felt impossible? What are you proud of?</p>' +
    '<button class="btn btn-cream" type="button" data-action="capsule">Create time capsule ' + icons.arrow + '</button></div></div>' +
    '<section class="content-section vault-section">' + sectionTitle("Moments worth remembering",
      capsules.length + " preserved milestones in " + escape(project.name) + ".",
      '<button type="button" class="text-cta" data-action="capsule">Add a moment ' + icons.plus + '</button>') +
    (capsules.length ? '<div class="capsule-grid">' + capsules.map(capsuleCard).join("") + '</div>' :
      '<div class="blank-panel"><h3>No capsules yet.</h3><p>Start with a small win, a tough lesson or the day you began.</p></div>') +
    '</section><section class="content-section">' +
    sectionTitle("Living project memory", "Write what is often lost between commits, conversations and teams.") +
    '<div class="panel notes-panel">' + notesForm(project) + '</div></section>';
}
function renderHandover() {
  const project = currentProject();
  if (!project) return emptyScreen("PORTABLE CONTEXT", "Nothing to hand over yet.", "Connect a project to generate a complete project brief.");
  const md = makeHandover(project);
  return '<div class="page-head"><div><span class="eyebrow">EVERY CHAPTER, PORTABLE</span><h1>Give the next mind a head start.</h1>' +
    '<p>Generate a structured briefing for Claude, ChatGPT, Gemini, your teammate or your future self.</p></div>' + selector() + '</div>' +
    demoNotice() +
    '<div class="handover-intro"><div class="handover-badge">' + icons.archive + '</div><div><h2>Context is the real superpower.</h2>' +
    '<p>This handover combines observed GitHub history with your personal project notes and frozen milestones. It never invents missing history.</p></div>' +
    '<div class="handover-buttons"><button class="btn btn-quiet" data-action="copyHandover" type="button">' + icons.copy + ' Copy</button>' +
    '<button class="btn btn-primary" data-action="downloadHandover" type="button">' + icons.download + ' Download .md</button></div></div>' +
    '<div class="handover-layout"><div class="panel document-panel"><div class="document-head"><div class="document-dots"><i></i><i></i><i></i></div><span>' +
    escape(project.name.toUpperCase()) + '_HANDOVER.md</span><span class="file-type">MARKDOWN</span></div>' +
    '<textarea id="handoverPreview" readonly spellcheck="false" aria-label="Generated Markdown handover">' + escape(md) + '</textarea></div>' +
    '<aside class="handover-side"><div class="panel"><span class="micro-label">INCLUDED IN THIS EXPORT</span>' +
    '<div class="included-list"><div>' + icons.check + ' Repository identity</div><div>' + icons.check +
    ' Recent commit history</div><div>' + icons.check + ' Architecture map</div><div>' + icons.check +
    ' Maintenance signals</div><div>' + icons.check + ' Your decisions & next steps</div><div>' + icons.check +
    ' Time capsule milestones</div></div><button class="text-cta" type="button" data-view="vault">Edit project memory ' + icons.arrow + '</button></div>' +
    '<div class="panel archive-panel"><span class="micro-label">BRING THE WHOLE WORKSPACE</span><h3>Beyond a single project.</h3>' +
    '<p>Export or restore all projects, local notes, cached repository data and time capsules in one JSON file.</p>' +
    '<button type="button" class="btn btn-outline full-button" data-action="archive">' + icons.download + ' Export workspace</button>' +
    '<button type="button" class="btn btn-quiet full-button" data-action="import">' + icons.archive + ' Import archive</button></div>' +
    '<p class="handover-fineprint">Generated from the data currently in your browser. Review for sensitive personal notes before sharing. Verify runtime configuration, production state and details beyond the recent GitHub sample.</p></aside></div>';
}

function render() {
  const focused = document.activeElement;
  const focusId = focused?.id;
  let focusStart = null;
  if (focused && ["text", "search"].includes(focused.type)) {
    try { focusStart = focused.selectionStart; } catch { /* irrelevant */ }
  }
  const embedded = new URLSearchParams(location.search).has("embed");
  const embeddedTheme = embedded ? (window.__agoraTheme || "light") : null;
  if (embedded) applyEchoTheme(document.documentElement, embeddedTheme, window.__agoraThemeTokens);
  else document.documentElement.setAttribute("data-theme", state.theme);
  el("crumb").textContent = ({ overview: "Overview", projects: "Projects", timeline: "Timeline", architecture: "Architecture", vault: "Time capsule", handover: "AI handover" })[currentView];
  el("themeButton").textContent = state.theme === "light" ? "☾" : "☀";
  el("themeButton").hidden = embedded;
  el("themeButton").setAttribute("aria-hidden", String(embedded));
  el("themeButton").setAttribute("aria-label", state.theme === "light" ? "Switch to dark mode" : "Switch to light mode");
  document.querySelectorAll("[data-view]").forEach(item => {
    if (item.classList.contains("nav-link")) {
      const active = item.dataset.view === currentView;
      item.classList.toggle("active", active);
      if (active) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    }
  });
  const pages = {
    overview: renderOverview, projects: renderProjects, timeline: renderTimeline,
    architecture: renderArchitecture, vault: renderVault, handover: renderHandover
  };
  el("main").innerHTML = pages[currentView]();
  if (focusId) {
    const input = el(focusId);
    if (input && input.tagName === "INPUT") {
      input.focus({ preventScroll: true });
      if (focusStart !== null) try { input.setSelectionRange(focusStart, focusStart); } catch { /* search input */ }
    }
  }
}

function downloadFile(content, filename, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = filename;
  document.body.append(anchor); anchor.click(); anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const box = document.createElement("textarea");
    box.value = value; box.style.position = "fixed"; box.style.left = "-9999px";
    document.body.append(box); box.select();
    const ok = document.execCommand("copy"); box.remove();
    if (!ok) throw new Error("Copy failed. Select the handover text and copy it manually.");
  }
}
async function connectRepository(input) {
  if (busy) return;
  busy = true;
  const submit = el("addSubmit");
  if (submit) { submit.disabled = true; submit.textContent = "Reading GitHub…"; }
  try {
    const fullName = parseRepository(input);
    const result = await fetchPublicRepository(fullName);
    const previous = state.projects.find(p => p.id === projectId(fullName));
    if (previous && !previous.demo) {
      result.project.notes = previous.notes;
      result.project.capsules = previous.capsules;
      if (result.incomplete.includes("commits")) result.project.commits = previous.commits;
      if (result.incomplete.includes("file tree")) result.project.files = previous.files;
      if (result.incomplete.includes("languages")) result.project.languages = previous.languages;
    }
    state.projects = state.projects.filter(p => p.id !== projectId(fullName) && !p.demo);
    state.projects.unshift(result.project);
    state.selectedId = result.project.id;
    persist();
    closeDialogs(); showView("projects");
    notify(result.incomplete.length
      ? "Connected with partial GitHub data (unavailable: " + result.incomplete.join(", ") + ")."
      : previous ? "Repository refreshed. Your personal memory is preserved." : "Repository connected. Your story starts here.");
  } catch (error) {
    notify(error.message || "Could not connect this repository.", "error");
  } finally {
    busy = false;
    if (submit) { submit.disabled = false; submit.textContent = "Connect repository →"; }
  }
}
function filename(name, ext) {
  return (name || "continuum").replace(/[^A-Za-z0-9-]/g, "_") + ext;
}

document.addEventListener("click", event => {
  const button = event.target.closest("[data-action], [data-view]");
  if (!button) return;
  if (button.dataset.view) {
    event.preventDefault();
    showView(button.dataset.view);
    return;
  }
  const action = button.dataset.action;
  const id = button.dataset.id;
  if (action === "add") { el("addForm").reset(); openModal("addDialog"); el("repoInput").focus(); }
  if (action === "closeModal") closeDialogs();
  if (action === "openMenu") document.body.classList.add("menu-open");
  if (action === "closeMenu") document.body.classList.remove("menu-open");
  if (action === "theme" && !new URLSearchParams(location.search).has("embed")) { state.theme = state.theme === "light" ? "dark" : "light"; persist(); render(); }
  if (action === "openProject") { chooseProject(id); showView("architecture"); }
  if (action === "suggest") { el("repoInput").value = button.dataset.repo; el("repoInput").focus(); }
  if (action === "connect") { el("addForm").reset(); el("repoInput").value = button.dataset.repo; openModal("addDialog"); }
  if (action === "capsule") {
    if (!currentProject()) { notify("Connect a project first.", "error"); return; }
    el("capsuleForm").reset(); openModal("capsuleDialog"); el("capsuleName").focus();
  }
  if (action === "timelineScope") { timelineAll = button.dataset.scope === "all"; render(); }
  if (action === "archive") {
    downloadFile(createArchive(state), "continuum-workspace-" + new Date().toISOString().slice(0, 10) + ".json", "application/json");
    notify("Workspace archive downloaded. Store it somewhere safe.");
  }
  if (action === "import") { el("importForm").reset(); openModal("importDialog"); }
  if (action === "copyHandover") {
    const project = currentProject();
    if (project) copyText(makeHandover(project)).then(() => notify("Handover copied to clipboard.")).catch(e => notify(e.message, "error"));
  }
  if (action === "downloadHandover") {
    const project = currentProject();
    if (project) {
      downloadFile(makeHandover(project), filename(project.fullName, "_HANDOVER.md"), "text/markdown;charset=utf-8");
      notify("Portable Markdown handover downloaded.");
    }
  }
  if (action === "refresh") {
    const project = currentProject();
    if (project && !project.demo) connectRepository(project.fullName);
  }
  if (action === "remove") {
    const project = currentProject();
    if (!project || !window.confirm("Remove " + project.fullName + " and its local memories from this browser? Export an archive first if you want to keep them.")) return;
    state.projects = state.projects.filter(p => p.id !== project.id);
    state.selectedId = state.projects[0]?.id || null;
    persist(); showView("projects"); notify("Project removed from this browser.");
  }
});
document.addEventListener("input", event => {
  const field = event.target;
  if (field.id === "projectSearch") { projectFilter = field.value; render(); }
  if (field.id === "timelineSearch") { timelineFilter = field.value; render(); }
  if (field.id === "fileSearch") { architectureFilter = field.value; render(); }
});
document.addEventListener("change", event => {
  if (event.target.id === "projectSelect") chooseProject(event.target.value);
});
document.addEventListener("submit", async event => {
  if (event.target.id === "addForm") {
    event.preventDefault();
    await connectRepository(el("repoInput").value);
  }
  if (event.target.id === "capsuleForm") {
    event.preventDefault();
    const project = currentProject();
    if (!project) return;
    project.capsules = project.capsules || [];
    project.capsules.unshift(createCapsule(project, el("capsuleName").value, el("capsuleMessage").value));
    persist(); closeDialogs(); render(); notify("Moment preserved in your local time capsule.");
  }
  if (event.target.id === "notesForm") {
    event.preventDefault();
    const project = currentProject();
    if (!project) return;
    project.notes = {
      vision: el("note-vision").value, decisions: el("note-decisions").value,
      next: el("note-next").value, risks: el("note-risks").value
    };
    persist(); notify("Project context saved. It is included in your next handover.");
  }
  if (event.target.id === "importForm") {
    event.preventDefault();
    const file = el("importFile").files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { notify("Archive must be smaller than 5 MB.", "error"); return; }
    try {
      const projects = importArchive(await file.text());
      const before = { projects: state.projects, selectedId: state.selectedId };
      state.projects = projects;
      state.selectedId = projects[0]?.id || null;
      if (!persist()) {
        state.projects = before.projects; state.selectedId = before.selectedId;
        notify("Restore was not saved; your existing workspace remains active.", "error");
        return;
      }
      closeDialogs(); showView("projects");
      notify("Workspace restored: " + projects.length + " projects.");
    } catch (error) {
      notify(error.message || "Could not read this archive.", "error");
    }
  }
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") document.body.classList.remove("menu-open");
  if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName) && !document.querySelector("dialog[open]")) {
    const search = el("projectSearch") || el("timelineSearch") || el("fileSearch");
    if (search) { event.preventDefault(); search.focus(); }
  }
});
for (const dialog of document.querySelectorAll("dialog")) {
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
}
window.addEventListener("hashchange", () => {
  const view = location.hash.slice(1);
  if (VIEWS.includes(view) && view !== currentView) { currentView = view; render(); }
});
el("todayLabel").textContent = new Date().toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }).toUpperCase();
window.addEventListener("message", event => {
  if (event.origin !== location.origin || event.source !== window.parent) return;
  if (event.data?.type === "agora:open-record" && event.data.version === 1 && typeof event.data.key === "string") {
    const key = event.data.key;
    const projectMatch = key.match(/^project:([a-zA-Z0-9_-]{1,100})$/);
    const capsuleMatch = key.match(/^capsule:([a-zA-Z0-9_-]{1,100}):([a-zA-Z0-9_-]{1,100})$/);
    const projectId = projectMatch?.[1] || capsuleMatch?.[1];
    if (projectId && state.projects.some(project => project.id === projectId)) {
      chooseProject(projectId);
      showView(capsuleMatch ? "vault" : "projects");
    }
    return;
  }
  if (event.data?.type !== "agora:theme" || !isEchoTheme(event.data.theme)) return;
  window.__agoraTheme = event.data.theme;
  window.__agoraThemeTokens = event.data.tokens && typeof event.data.tokens === "object" ? event.data.tokens : null;
  render();
});
render();
