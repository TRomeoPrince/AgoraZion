import { icon } from './icons.js';
import { escapeHtml as E, shortDate, daysTo2030 } from './core.js';

export const NAV = [
  { key: 'overview', label: 'Overview', icon: 'grid', group: 'WORKSPACE' },
  { key: 'projects', label: 'My Empire', icon: 'layers', group: 'WORKSPACE' },
  { key: 'missions', label: 'Mission Control', icon: 'target', group: 'WORKSPACE' },
  { key: 'finance', label: 'My Money', icon: 'wallet', group: 'WORKSPACE' },
  { key: 'vault', label: 'My Brain', icon: 'book', group: 'INTELLIGENCE' },
  { key: 'council', label: 'AI Council', icon: 'sparkles', group: 'INTELLIGENCE' },
  { key: 'capsule', label: '2030 Time Capsule', icon: 'hourglass', group: 'INTELLIGENCE' },
  { key: 'settings', label: 'Settings', icon: 'settings', group: 'SYSTEM' }
];
const names = Object.fromEntries(NAV.map(function (n) { return [n.key, n.label]; }));
export function pill(text, tone = '') {
  return "<span class='pill " + tone + "'>" + E(text) + "</span>";
}
export function emptyState(iconName, headline, text, action = '', actionLabel = '') {
  return "<div class='empty-state'><div class='empty-icon'>" + icon(iconName, 25) + "</div><h3>" +
    E(headline) + "</h3><p>" + E(text) + "</p>" +
    (action ? "<button class='btn btn-primary btn-sm' data-action='" + E(action) + "'>" + icon('plus', 15) + E(actionLabel) + "</button>" : '') + "</div>";
}
function sidebar(data, ui) {
  let group = '';
  const menu = NAV.map(function (n) {
    let section = '';
    if (n.group !== group) { group = n.group; section = "<div class='sidebar-label'>" + group + "</div>"; }
    return section + "<button type='button' class='nav-link " + (ui.page === n.key ? 'active' : '') +
      "' data-nav='" + n.key + "' aria-current='" + (ui.page === n.key ? 'page' : 'false') + "'>" +
      icon(n.icon, 19) + "<span>" + n.label + "</span>" +
      (n.key === 'capsule' ? "<span class='nav-diamond'></span>" : '') + "</button>";
  }).join('');
  return "<aside class='sidebar " + (ui.sidebarOpen ? 'sidebar-open' : '') + "' aria-label='Primary'>" +
    "<div class='brand'><div class='brand-mark' aria-hidden='true'><span></span><span></span><span></span></div><div><strong>PRINCE<span>OS</span></strong><small>THE FOUNDER'S DESK</small></div></div>" +
    "<div class='sidebar-divider'></div><nav class='sidebar-nav' aria-label='Primary navigation'>" + menu + "</nav>" +
    "<div class='sidebar-bottom'><button class='capsule-mini' data-nav='capsule'><div class='capsule-mini-icon'>" + icon('hourglass', 17) +
    "</div><div><strong>A message for 2030</strong><small>" + daysTo2030() + " days until the future</small></div>" + icon('up', 14) + "</button>" +
    "<div class='profile'><div class='avatar'>" + E((data.settings.founder || 'P').slice(0, 1).toUpperCase()) +
    "</div><div class='profile-name'><strong>" + E(data.settings.founder) + "</strong><small>Founder · Local workspace</small></div>" +
    "<button class='profile-settings' title='Settings' aria-label='Settings' data-nav='settings'>" + icon('settings', 17) + "</button></div></div></aside>";
}
function topbar(data, ui) {
  return "<header class='topbar'><div class='topbar-left'><button type='button' class='icon-btn mobile-toggle' aria-label='Open menu' data-action='toggle-menu'>" +
    icon('menu', 21) + "</button><div class='breadcrumbs'><span>WORKSPACE</span>" + icon('right', 14) +
    "<strong>" + E(names[ui.page] || 'Overview') + "</strong></div></div>" +
    "<div class='topbar-actions'><span class='today'>" + icon('calendar', 15) +
    new Date().toLocaleDateString('en-UG', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) +
    "</span><button class='search-trigger' data-action='command' title='Search or navigate (Ctrl+K)'>" +
    icon('search', 17) + "<span>Search anything...</span><kbd>Ctrl K</kbd></button>" +
    "<button class='icon-btn theme-toggle' title='Toggle appearance' aria-label='Toggle appearance' data-action='theme'>" +
    icon(data.settings.theme === 'dark' ? 'sun' : 'moon', 18) +
    "</button><button class='top-avatar' data-nav='settings' title='Settings' aria-label='Open settings'>" + E(data.settings.founder.slice(0, 1).toUpperCase()) +
    "</button></div></header>";
}
function modalWrap(ui) {
  if (!ui.modalContent) return '';
  return "<div class='overlay' data-action='dismiss-modal'><div class='modal' role='dialog' aria-modal='true' aria-label='Editor' onclick=''>" +
    "<div class='modal-top'><div><span class='eyebrow'>PRINCE OS</span><h2>" + E(ui.modalTitle || 'Edit') +
    "</h2></div><button class='icon-btn' aria-label='Close dialog' data-action='dismiss-modal'>" + icon('x', 20) +
    "</button></div><div class='modal-inner'>" + ui.modalContent + "</div></div></div>";
}
export function renderShell(data, ui, content) {
  return "<div class='app-shell'><a class='skip-link' href='#main-content'>Skip to main content</a>" + sidebar(data, ui) +
    (ui.sidebarOpen ? "<div class='mobile-scrim' data-action='toggle-menu'></div>" : '') +
    "<div class='app-main'>" + topbar(data, ui) + "<main id='main-content' tabindex='-1' class='content'>" + content +
    "<footer class='footer'><span><span class='footer-signal'></span> Local-first. Yours to keep.</span><span>PRINCE OS · Born Dec 01, 2026</span></footer></main></div>" +
    "<input id='backup-file' accept='.json,application/json' type='file' hidden>" +
    (ui.toast ? "<div class='toast " + (ui.toastKind || '') + "' role='" + (ui.toastKind === 'error' ? 'alert' : 'status') + "' aria-atomic='true'>" + icon(ui.toastKind === 'error' ? 'alert' : 'checkcircle', 18) +
      E(ui.toast) + "</div>" : '') +
    modalWrap(ui) + (ui.commandOpen ? commandPalette(ui) : '') + "</div>";
}
function commandPalette(ui) {
  const query = (ui.commandQuery || '').toLowerCase().trim();
  const hits = NAV.filter(function (n) { return !query || n.label.toLowerCase().includes(query) || n.key.includes(query); });
  return "<div class='overlay command-overlay' data-action='close-command'><div class='command-box' role='dialog' aria-modal='true' aria-label='Command palette'>" +
    "<div class='command-input-wrap'>" + icon('search', 21) + "<input id='command-input' type='search' placeholder='Where would you like to go?' value='" +
    E(ui.commandQuery || '') + "' autocomplete='off' aria-label='Search sections'><kbd>ESC</kbd></div>" +
    "<div class='command-results'><span class='eyebrow'>JUMP TO</span>" +
    (hits.length ? hits.map(function (n) {
      return "<button class='command-result' data-nav='" + n.key + "'>" + icon(n.icon, 20) + "<span>" + n.label +
        "</span>" + icon('arrow', 16) + "</button>";
    }).join('') : "<p class='muted command-empty'>No matching sections.</p>") + "</div></div></div>";
}
export function sectionHeader(eyebrow, title, subtitle, actions = '') {
  return "<div class='section-heading'><div><div class='eyebrow'>" + E(eyebrow) + "</div><h1>" + E(title) +
    "</h1><p>" + E(subtitle) + "</p></div><div class='section-actions'>" + actions + "</div></div>";
}
export function dataNote() {
  return "<div class='data-note'>" + icon('info', 16) +
    "<span>Starter information is illustrative, not a live status report. Edit it or refresh public GitHub repositories.</span></div>";
}
export function projectName(data, id) {
  return data.projects.find(function (p) { return p.id === id; })?.name || 'General';
}
export function field(label, name, value, opts = {}) {
  const required = opts.required ? ' required' : '';
  const max = opts.max || 200;
  const type = opts.type || 'text';
  const more = opts.extra || '';
  return "<label class='field'><span>" + E(label) + "</span><input name='" + E(name) + "' type='" + type + "' value='" + E(value ?? '') +
    "' maxlength='" + max + "' placeholder='" + E(opts.placeholder || '') + "'" + required + ' ' + more + "></label>";
}
export function textareaField(label, name, value, max = 2500, hint = '') {
  return "<label class='field'><span>" + E(label) + "</span><textarea name='" + E(name) + "' rows='5' maxlength='" +
    max + "'>" + E(value ?? '') + "</textarea>" + (hint ? "<small>" + E(hint) + "</small>" : '') + "</label>";
}
export function selectField(label, name, value, options) {
  return "<label class='field'><span>" + E(label) + "</span><select name='" + E(name) + "'>" + options.map(function (opt) {
    const val = typeof opt === 'string' ? opt : opt.value;
    const title = typeof opt === 'string' ? opt : opt.label;
    return "<option value='" + E(val) + "' " + (val === value ? 'selected' : '') + ">" + E(title) + "</option>";
  }).join('') + "</select></label>";
}
export function dialogActions(label) {
  return "<div class='dialog-actions'><button type='button' class='btn btn-ghost' data-action='dismiss-modal'>Cancel</button>" +
    "<button type='submit' class='btn btn-primary'>" + icon('check', 17) + E(label) + "</button></div>";
}
export function shortActivity(data, limit = 5) {
  if (!data.activity.length) return emptyState('activity', 'No activity yet', 'Your actions will appear here.');
  return data.activity.slice(0, limit).map(function (a) {
    return "<div class='activity-item'><span class='activity-dot'></span><div><strong>" + E(a.title) +
      "</strong><p>" + E(a.detail) + "</p><small>" + shortDate(a.at) + "</small></div></div>";
  }).join('');
}
