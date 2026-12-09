import {
  starterData, normalizeData, newId, localDate, cleanText, clamp, safeUrl, addActivity, mergePublicRepos, STAGES
} from './core.js';
import { loadData, saveData, exportData, importData, registerOffline } from './store.js';
import { renderShell, NAV } from './layout.js';
import { renderDialog } from './forms.js';
import { renderOverview } from './pages/overview.js';
import { renderProjects } from './pages/projects.js';
import { renderMissions } from './pages/missions.js';
import { renderFinance } from './pages/finance.js';
import { renderVault } from './pages/vault.js';
import { buildPrompt, renderCouncil } from './pages/council.js';
import { renderCapsule } from './pages/capsule.js';
import { renderSettings } from './pages/settings.js';
import { embedded, registerWorkspaceContextProvider, refreshWorkspaceContext, publishWorkspaceActivity } from '../../src/workspace-bridge.js';
import { isTheme } from '../../src/themes.js';

function applyAgoraAppearance(theme = window.__agoraTheme, tokens = window.__agoraThemeTokens) {
  if (!embedded || !isTheme(theme)) return;
  const root = document.documentElement;
  root.dataset.agoraTheme = theme;
  root.dataset.theme = theme.endsWith('dark') || theme === 'dark' ? 'dark' : 'light';
  if (!tokens || typeof tokens !== 'object') return;
  const vars = {
    '--bg': tokens.canvas, '--sidebar': tokens.nav || tokens.surface,
    '--panel': tokens.surface, '--panel-2': tokens.surfaceSoft,
    '--panel-hover': tokens.navActive || tokens.surfaceSoft,
    '--text': tokens.ink, '--heading': tokens.ink,
    '--muted': tokens.muted, '--faint': tokens.softInk || tokens.muted,
    '--border': tokens.border, '--line': tokens.border,
    '--accent': tokens.accent, '--accent-2': tokens.accentHover || tokens.accent,
    '--primary-text': tokens.colorScheme === 'dark' ? '#10131d' : '#ffffff',
    '--shadow': tokens.shadow, '--input': tokens.surfaceSoft,
    '--topbar': tokens.nav, '--soft': tokens.accentSoft || tokens.surfaceSoft,
    '--agora-font-body': tokens.fontBody, '--agora-font-headline': tokens.fontHeadline,
    '--agora-hero-deep': tokens.hero?.brandDeep, '--agora-hero-mid': tokens.hero?.brandMid,
    '--agora-hero-end': tokens.hero?.brandEnd, '--agora-hero-glow': tokens.hero?.brandGlow,
    '--agora-hero-muted': tokens.hero?.heroMuted, '--agora-hero-accent': tokens.hero?.heroAccent
  };
  for (const [name, value] of Object.entries(vars)) {
    if (typeof value === 'string' && value.trim()) root.style.setProperty(name, value);
  }
  root.style.colorScheme = tokens.colorScheme === 'dark' ? 'dark' : 'light';
}

const root = document.getElementById('app');
let data = loadData();
registerWorkspaceContextProvider(() => ({
  searchEntries: [
    ...data.projects.map(item => ({ key: 'project:' + item.id, title: item.name, subtitle: item.category + ' · ' + item.stage, keywords: item.description, kind: 'repository' })),
    ...data.tasks.map(item => ({ key: 'task:' + item.id, title: item.title, subtitle: 'Task · ' + item.status, keywords: item.notes, kind: 'task' })),
    ...data.notes.map(item => ({ key: 'note:' + item.id, title: item.title, subtitle: 'Note · ' + item.category, keywords: item.content, kind: 'note' }))
  ],
  aiContext: [
    'Projects:\n' + data.projects.map(item => '- ' + item.name + ' (' + item.stage + '): ' + item.description).join('\n'),
    'Tasks:\n' + data.tasks.map(item => '- ' + item.title + ' [' + item.status + ']: ' + item.notes).join('\n'),
    'Notes:\n' + data.notes.map(item => '- ' + item.title + ': ' + item.content).join('\n')
  ].join('\n\n').slice(0, 6000)
}));
const validPages = new Set(NAV.map(function (n) { return n.key; }));
const firstPage = window.location.hash.replace(/^#\/?/, '');
const ui = {
  page: validPages.has(firstPage) ? firstPage : 'overview',
  search: '', stage: 'All', noteCategory: 'All',
  financeCurrency: data.settings.currency, aiRole: 'builder', aiProject: '',
  aiInstruction: '', revealLetter: false, sidebarOpen: false, syncing: false,
  modal: null, modalContent: '', modalTitle: '', toast: '', toastKind: '',
  commandOpen: false, commandQuery: ''
};
let toastTimer;
let dialogReturnFocus = null;
let commandReturnFocus = null;

function restoreCommandFocus() {
  const previous = commandReturnFocus;
  commandReturnFocus = null;
  requestAnimationFrame(function () {
    const target = previous && Array.from(root.querySelectorAll('[data-action]')).find(function (element) {
      return element.getAttribute('data-action') === previous.action &&
        element.getAttribute('data-id') === previous.id;
    });
    if (target) target.focus();
    else root.querySelector('#main-content')?.focus();
  });
}

function openCommandPalette() {
  const active = document.activeElement;
  commandReturnFocus = active && root.contains(active) ? {
    action: active.getAttribute('data-action') || '',
    id: active.getAttribute('data-id') || ''
  } : null;
  ui.commandOpen = true;
  ui.commandQuery = '';
  render();
  requestAnimationFrame(function () { root.querySelector('#command-input')?.focus(); });
}

function closeCommandPalette() {
  ui.commandOpen = false;
  render();
  restoreCommandFocus();
}

function restoreDialogFocus() {
  const previous = dialogReturnFocus;
  dialogReturnFocus = null;
  if (!previous) return;
  requestAnimationFrame(function () {
    const target = Array.from(root.querySelectorAll('[data-action]')).find(function (element) {
      return element.getAttribute('data-action') === previous.action &&
        element.getAttribute('data-id') === previous.id;
    });
    if (target) target.focus();
    else root.querySelector('#main-content')?.focus();
  });
}

function currentView() {
  switch (ui.page) {
    case 'projects': return renderProjects(data, ui);
    case 'missions': return renderMissions(data, ui);
    case 'finance': return renderFinance(data, ui);
    case 'vault': return renderVault(data, ui);
    case 'council': return renderCouncil(data, ui);
    case 'capsule': return renderCapsule(data, ui);
    case 'settings': return renderSettings(data, ui);
    default: return renderOverview(data, ui);
  }
}
function render() {
  const embedded = new URLSearchParams(location.search).get('embed') === '1';
  document.body.classList.toggle('agora-embedded', embedded);
  const dialog = renderDialog(data, ui.modal);
  ui.modalContent = dialog?.content || '';
  ui.modalTitle = dialog?.title || '';
  if (embedded && window.__agoraTheme) applyAgoraAppearance();
  else document.documentElement.setAttribute('data-theme', data.settings.theme);
  document.title = (NAV.find(function (p) { return p.key === ui.page; })?.label || 'Overview') + ' · PRINCE OS';
  root.innerHTML = renderShell(data, ui, currentView());
  document.body.classList.toggle('dialog-open', Boolean(ui.modal || ui.commandOpen));
}
function notice(text, kind = 'success') {
  ui.toast = text;
  ui.toastKind = kind;
  clearTimeout(toastTimer);
  render();
  toastTimer = setTimeout(function () { ui.toast = ''; render(); }, 3800);
}
function persist(title, detail) {
  if (title) addActivity(data, title, detail || '');
  data = normalizeData(data);
  refreshWorkspaceContext();
  const stored = saveData(data);
  if (stored && title) publishWorkspaceActivity();
  ui.modal = null;
  if (!stored) notice('Browser storage is blocked or full. Export your data now.', 'error');
  else if (title) notice(title);
  else render();
  restoreDialogFocus();
}
function go(page) {
  if (!validPages.has(page)) page = 'overview';
  ui.page = page; ui.search = ''; ui.sidebarOpen = false; ui.commandOpen = false; ui.commandQuery = '';
  ui.modal = null;
  window.history.replaceState({}, '', '#/' + page);
  window.scrollTo({ top: 0, behavior: 'instant' });
  commandReturnFocus = null;
  render();
  requestAnimationFrame(function () { root.querySelector('#main-content')?.focus(); });
}
function openModal(type, id = '') {
  const active = document.activeElement;
  dialogReturnFocus = active && root.contains(active) ? {
    action: active.getAttribute('data-action') || '',
    id: active.getAttribute('data-id') || ''
  } : null;
  ui.modal = { type, id };
  render();
  requestAnimationFrame(function () { root.querySelector('.modal input:not([type="hidden"]), .modal textarea, .modal select')?.focus(); });
}
function closeModal() { ui.modal = null; render(); restoreDialogFocus(); }
function confirmDelete(type, id) {
  const map = {
    'delete-project': { collection: 'projects', label: 'project' },
    'delete-task': { collection: 'tasks', label: 'mission' },
    'delete-note': { collection: 'notes', label: 'note' },
    'delete-transaction': { collection: 'transactions', label: 'transaction' },
    'delete-milestone': { collection: 'milestones', label: 'milestone' }
  };
  const item = map[type];
  if (!item || !window.confirm('Delete this ' + item.label + '? This cannot be undone unless you have a backup.')) return;
  if (type === 'delete-milestone') data.capsule.milestones = data.capsule.milestones.filter(function (x) { return x.id !== id; });
  else {
    data[item.collection] = data[item.collection].filter(function (x) { return x.id !== id; });
    if (type === 'delete-project') data.tasks.forEach(function (t) { if (t.projectId === id) t.projectId = ''; });
  }
  persist('Deleted ' + item.label, 'Removed from the local workspace.');
}
async function syncGitHub() {
  if (ui.syncing) return;
  ui.syncing = true;
  render();
  try {
    const all = [];
    for (let page = 1; page <= 3; page++) {
      const url = 'https://api.github.com/users/' + encodeURIComponent(data.settings.github) +
        '/repos?per_page=100&page=' + page + '&sort=updated';
      const response = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } });
      if (!response.ok) {
        if (response.status === 403) throw new Error('GitHub public API rate limit reached. Try again later.');
        if (response.status === 404) throw new Error('GitHub username not found. Check Settings.');
        throw new Error('GitHub request failed (' + response.status + ').');
      }
      const repos = await response.json();
      if (!Array.isArray(repos)) throw new Error('Unexpected GitHub response.');
      all.push(...repos);
      if (repos.length < 100) break;
    }
    const result = mergePublicRepos(data, all);
    data.meta.githubSyncedAt = new Date().toLocaleString('en-UG');
    ui.syncing = false;
    persist('GitHub import complete', result.added + ' new public repositories, ' + result.updated +
      ' already tracked. Project stages were not guessed.');
  } catch (error) {
    ui.syncing = false;
    notice(error.message || 'GitHub could not be reached. Your local workspace is unchanged.', 'error');
  }
}
async function copyPrompt() {
  const project = data.projects.find(function (p) { return p.id === ui.aiProject; });
  const prompt = buildPrompt(ui.aiRole, project, ui.aiInstruction);
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(prompt);
    } else {
      const scratch = document.createElement('textarea');
      scratch.value = prompt;
      scratch.style.position = 'fixed'; scratch.style.opacity = '0';
      document.body.appendChild(scratch); scratch.focus(); scratch.select();
      const worked = document.execCommand('copy');
      scratch.remove();
      if (!worked) throw new Error('Clipboard unavailable');
    }
    notice('Council brief copied. Paste it into your chosen assistant.');
  } catch (_) {
    notice('Copy unavailable here. Select the brief and copy it manually.', 'error');
  }
}
function saveForm(form) {
  const fd = new FormData(form);
  const v = function (key, max = 2500) { return cleanText(fd.get(key), max); };
  const id = form.getAttribute('data-id') || '';
  const name = form.getAttribute('data-form');
  const existing = (list) => list.find(function (x) { return x.id === id; });
  if (name === 'project') {
    const project = existing(data.projects);
    const title = v('name', 90);
    if (!title) return notice('Every project needs a name.', 'error');
    const details = {
      name: title, category: v('category', 60) || 'General',
      stage: STAGES.includes(v('stage')) ? v('stage') : 'Unsorted',
      progress: Math.round(clamp(fd.get('progress'), 0, 100)), description: v('description', 1400),
      repo: safeUrl(v('repo', 400)), site: safeUrl(v('site', 400)),
      accent: v('accent', 20), updatedAt: localDate(), source: 'manual'
    };
    if (project) Object.assign(project, details);
    else data.projects.unshift({ id: newId(), ...details });
    persist(project ? 'Project updated' : 'Project created', title);
  } else if (name === 'task') {
    const task = existing(data.tasks);
    const title = v('title', 180);
    if (!title) return notice('Give your mission a name.', 'error');
    const details = {
      title, projectId: v('projectId', 90), status: v('status', 20),
      priority: v('priority', 20), due: v('due', 10), notes: v('notes', 2500),
      source: 'manual'
    };
    if (task) Object.assign(task, details);
    else data.tasks.unshift({ id: newId(), createdAt: localDate(), ...details });
    persist(task ? 'Mission updated' : 'Mission created', title);
  } else if (name === 'transaction') {
    const amount = Number(fd.get('amount'));
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1e12) return notice('Enter a valid, positive amount.', 'error');
    data.transactions.unshift({
      id: newId(), label: v('label', 160) || 'Transaction',
      kind: v('kind', 20), amount, currency: v('currency', 3),
      projectId: v('projectId', 90), date: v('date', 10) || localDate()
    });
    persist('Transaction recorded', 'A manual entry was added to your journal.');
  } else if (name === 'note') {
    const note = existing(data.notes);
    const title = v('title', 180);
    if (!title) return notice('Give the note a title.', 'error');
    const details = { title, category: v('category', 50) || 'General',
      content: v('content', 12000), pinned: fd.has('pinned'),
      updatedAt: localDate(), source: 'manual' };
    if (note) Object.assign(note, details);
    else data.notes.unshift({ id: newId(), ...details });
    persist(note ? 'Note updated' : 'Thought saved', title);
  } else if (name === 'letter') {
    data.capsule.letter = v('letter', 10000);
    data.capsule.updatedAt = localDate();
    ui.revealLetter = true;
    persist('Letter saved for the future', 'You updated your Time Capsule message.');
  } else if (name === 'milestone') {
    const title = v('title', 240);
    if (!title) return notice('Give this milestone a title.', 'error');
    data.capsule.milestones.unshift({
      id: newId(), title, date: v('date', 10) || localDate(), detail: v('detail', 800)
    });
    persist('Milestone recorded', title);
  } else if (name === 'settings') {
    const username = v('github', 60).replace(/[^a-zA-Z0-9-]/g, '');
    data.settings = {
      founder: v('founder', 60) || 'Prince',
      github: username || 'TRomeoPrince',
      currency: v('currency', 3) === 'USD' ? 'USD' : 'UGX',
      theme: v('theme', 10) === 'light' ? 'light' : 'dark'
    };
    ui.financeCurrency = data.settings.currency;
    persist('Preferences saved', 'Identity and appearance updated.');
  }
}
root.addEventListener('submit', function (event) {
  const form = event.target.closest('form[data-form]');
  if (!form) return;
  event.preventDefault();
  saveForm(form);
});
root.addEventListener('click', function (event) {
  const nav = event.target.closest('[data-nav]');
  if (nav) { event.preventDefault(); go(nav.getAttribute('data-nav')); return; }
  const stage = event.target.closest('[data-stage]');
  if (stage) { ui.stage = stage.getAttribute('data-stage'); render(); return; }
  const category = event.target.closest('[data-note-category]');
  if (category) { ui.noteCategory = category.getAttribute('data-note-category'); render(); return; }
  const curr = event.target.closest('[data-currency]');
  if (curr) { ui.financeCurrency = curr.getAttribute('data-currency'); render(); return; }
  const role = event.target.closest('[data-ai-role]');
  if (role) { ui.aiRole = role.getAttribute('data-ai-role'); render(); return; }
  const action = event.target.closest('[data-action]');
  if (!action) return;
  const type = action.getAttribute('data-action');
  const id = action.getAttribute('data-id');
  if (type === 'dismiss-modal' || type === 'close-command') {
    if (action.classList.contains('overlay') && event.target !== action) return;
    if (type === 'dismiss-modal') closeModal(); else closeCommandPalette();
    return;
  }
  if (type === 'toggle-menu') { ui.sidebarOpen = !ui.sidebarOpen; render(); return; }
  if (type === 'command') { openCommandPalette(); return; }
  if (type === 'theme') {
    data.settings.theme = data.settings.theme === 'dark' ? 'light' : 'dark';
    persist('', ''); return;
  }
  if (type.startsWith('delete-')) { confirmDelete(type, id); return; }
  if (type === 'advance-task') {
    const task = data.tasks.find(function (t) { return t.id === id; });
    if (!task || task.status === 'done') return;
    task.status = task.status === 'todo' ? 'doing' : 'done';
    persist(task.status === 'done' ? 'Mission completed' : 'Mission started', task.title);
    return;
  }
  if (type === 'pin-note') {
    const note = data.notes.find(function (n) { return n.id === id; });
    if (!note) return;
    note.pinned = !note.pinned;
    persist(note.pinned ? 'Note pinned' : 'Note unpinned', note.title); return;
  }
  if (type === 'sync-github') { syncGitHub(); return; }
  if (type === 'copy-prompt') { copyPrompt(); return; }
  if (type === 'reveal-letter') { ui.revealLetter = true; render(); return; }
  if (type === 'hide-letter') { ui.revealLetter = false; render(); return; }
  if (type === 'export') { exportData(data); notice('Your JSON backup was downloaded. Keep it somewhere safe.'); return; }
  if (type === 'import') { root.querySelector('#backup-file').click(); return; }
  if (type === 'reset') {
    if (!window.confirm('Reset all local projects, tasks, notes, finances and milestones? Export first.')) return;
    if (!window.confirm('This will replace the ENTIRE workspace on this device. Continue?')) return;
    data = starterData(); ui.financeCurrency = 'UGX'; ui.revealLetter = false;
    saveData(data); go('overview'); notice('Starter workspace restored.'); return;
  }
  if (type.startsWith('new-') || type.startsWith('edit-')) { openModal(type, id || ''); return; }
});
root.addEventListener('input', function (event) {
  const target = event.target;
  if (target.matches('[data-search]') || target.id === 'command-input') {
    const value = target.value;
    const key = target.getAttribute('data-search');
    const pos = target.selectionStart;
    if (key) ui.search = value;
    else ui.commandQuery = value;
    render();
    const replacement = key ? root.querySelector('[data-search="' + key + '"]') : root.querySelector('#command-input');
    if (replacement) {
      replacement.focus();
      try { replacement.setSelectionRange(pos, pos); } catch (_) {}
    }
  } else if (target.id === 'ai-instruction') {
    ui.aiInstruction = target.value;
    const project = data.projects.find(function (p) { return p.id === ui.aiProject; });
    const preview = root.querySelector('#ai-output');
    if (preview) preview.textContent = buildPrompt(ui.aiRole, project, ui.aiInstruction);
  }
});
root.addEventListener('change', async function (event) {
  const target = event.target;
  if (target.id === 'ai-project') {
    ui.aiProject = target.value; render(); return;
  }
  if (target.id === 'backup-file') {
    const file = target.files?.[0]; if (!file) return;
    try {
      const imported = await importData(file);
      if (!window.confirm('Replace this device\'s workspace with the selected backup? Export first if needed.')) return;
      data = imported; ui.financeCurrency = data.settings.currency; ui.revealLetter = false;
      const ok = saveData(data);
      go('overview');
      notice(ok ? 'Backup imported successfully.' : 'Backup loaded, but browser storage failed. Export again immediately.', ok ? 'success' : 'error');
    } catch (error) { notice(error.message || 'Unable to import backup.', 'error'); }
    finally { target.value = ''; }
  }
});
window.addEventListener('keydown', function (event) {
  if (event.key === 'Tab' && (ui.modal || ui.commandOpen)) {
    const dialog = root.querySelector('[role="dialog"][aria-modal="true"]');
    if (dialog) {
      const focusable = Array.from(dialog.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'))
        .filter(function (element) { return element.getClientRects().length > 0; });
      if (focusable.length) {
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
          event.preventDefault(); first.focus();
        }
      } else {
        event.preventDefault(); dialog.focus();
      }
    }
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    if (ui.commandOpen) closeCommandPalette();
    else openCommandPalette();
  } else if (event.key === 'Escape') {
    if (ui.commandOpen) closeCommandPalette();
    else if (ui.modal) closeModal();
    else if (ui.sidebarOpen) { ui.sidebarOpen = false; render(); }
  }
});
window.addEventListener('hashchange', function () {
  const page = location.hash.replace(/^#\/?/, '');
  if (validPages.has(page) && ui.page !== page) go(page);
});
render();
registerOffline();

window.addEventListener('agora:appearance', event => {
  window.__agoraTheme = event.detail.theme;
  document.body.classList.add('agora-embedded');
  render();
});


window.addEventListener('message', function (event) {
  if (event.origin !== location.origin || event.source !== window.parent) return;
  if (event.data?.type !== 'agora:open-record' || event.data.version !== 1 || typeof event.data.key !== 'string') return;
  const key = event.data.key;
  const parts = key.match(/^(project|task|note):([a-zA-Z0-9_-]{1,100})$/);
  if (!parts) return;
  const [, kind, id] = parts;
  if (kind === 'project' && data.projects.some(item => item.id === id)) {
    go('projects');
    const item = root.querySelector('[data-project-id="' + id + '"]');
    item?.scrollIntoView({ behavior: 'auto', block: 'center' });
  } else if (kind === 'task' && data.tasks.some(item => item.id === id)) {
    go('missions');
    const item = root.querySelector('[data-task-id="' + id + '"]');
    item?.scrollIntoView({ behavior: 'auto', block: 'center' });
  } else if (kind === 'note' && data.notes.some(item => item.id === id)) {
    go('vault');
    const item = root.querySelector('[data-note-id="' + id + '"]');
    item?.scrollIntoView({ behavior: 'auto', block: 'center' });
  }
});
