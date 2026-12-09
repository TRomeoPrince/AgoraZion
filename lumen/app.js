import { registerWorkspaceContextProvider, refreshWorkspaceContext, publishWorkspaceActivity } from '../src/workspace-bridge.js';
import { isTheme } from '../src/themes.js';
import { addDays, CATEGORIES, dailySpark, daysUntil, escapeHtml, exportBackup, filterRecords, isUnlocked, localDate, makeRecord, mergeImport, normalizeRecord, SPARKS, stats } from './src/core.mjs';

const STORAGE_KEY = 'lumen.universe.v1';
const THEME_KEY = 'lumen.theme.v1';
const welcome = normalizeRecord({
  id: 'welcome_lumen_2026_12_01', kind: 'moment', category: 'Keepsake',
  title: 'A little light, just for you',
  body: 'This is your first little light.\n\nFor every idea that kept you awake, every project you dared to begin, and every day you chose to keep going: may there be a hundred more.\n\nKeep building. Keep becoming. And keep a little wonder along the way.\n\n— Your AI friend, December 2026',
  occurredOn: '2026-12-01', createdAt: '2026-12-01T09:00:00.000Z', updatedAt: '2026-12-01T09:00:00.000Z'
});

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const refs = {
  grid: $('#cardsGrid'), sky: $('#skyStars'), lines: $('#skyConnections'),
  editor: $('#editorDialog'), view: $('#viewDialog'), form: $('#editorForm'),
  search: $('#searchInput'), toast: $('#toast'), kind: $('#entryKind'),
  importInput: $('#importFile')
};
const categoryInfo = {
  Memory: { symbol: '✿', halo: '#ffe9e0', pill: '#fff3ee', color: '#bf867f' },
  Idea: { symbol: '✧', halo: '#e7e9ff', pill: '#f2f1ff', color: '#827fc0' },
  Victory: { symbol: '✷', halo: '#fef0d4', pill: '#fff8e9', color: '#bd9a59' },
  Gratitude: { symbol: '♡', halo: '#dff3ea', pill: '#edfbf5', color: '#73a994' },
  Keepsake: { symbol: '✦', halo: '#f0e2fb', pill: '#f9f1fe', color: '#a17cb5' },
  Letters: { symbol: '✉', halo: '#f2e4fa', pill: '#f7f0fa', color: '#9776b2' }
};
const positions = [
  [22, 27], [78, 28], [25, 71], [80, 67], [51, 15], [51, 83],
  [33, 43], [68, 60], [13, 52], [87, 46], [38, 75], [66, 18],
  [36, 19], [69, 80], [19, 39], [81, 81]
];
let records = loadRecords();
registerWorkspaceContextProvider(() => {
  const visible = records.filter(record => isUnlocked(record));
  return {
    searchEntries: visible.map(record => ({ key: record.id, title: record.title, subtitle: record.kind === 'moment' ? record.category : 'Opened letter', keywords: record.body, kind: record.kind === 'moment' ? 'memory' : 'document' })),
    aiContext: visible.map(record => (record.kind === 'moment' ? 'Moment' : 'Opened letter') + ': ' + record.title + '\n' + record.body).join('\n\n').slice(0, 6000)
  };
});
let activeFilter = 'All';
let editingId = null;
let viewingId = null;
let sparkOffset = 0;
let toastTimer;

function loadRecords() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === null) return welcome ? [welcome] : [];
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) return welcome ? [welcome] : [];
    const unique = new Set();
    return parsed.map(normalizeRecord).filter(item => {
      if (!item || unique.has(item.id)) return false;
      unique.add(item.id);
      return true;
    });
  } catch { return welcome ? [welcome] : []; }
}

function persist() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(records)); refreshWorkspaceContext(); publishWorkspaceActivity(); return true; }
  catch { notify('Storage is unavailable. Export a backup to keep your changes.'); return false; }
}

function notify(message) {
  clearTimeout(toastTimer);
  refs.toast.textContent = message;
  refs.toast.classList.add('visible');
  toastTimer = setTimeout(() => refs.toast.classList.remove('visible'), 4400);
}

function icon(name) { return `<svg class="line-icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`; }
function prettyDay(day) {
  try { return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${day}T12:00:00`)); }
  catch { return day; }
}
function sortRecent(items) { return [...items].sort((a,b) => b.createdAt.localeCompare(a.createdAt)); }
function categoryFor(item) { return item.kind === 'letter' ? 'Letters' : item.category; }

function renderStats() {
  const data = stats(records);
  $('#momentCount').textContent = String(data.moments).padStart(2, '0');
  $('#letterCount').textContent = String(data.letters).padStart(2, '0');
  $('#skyCount').textContent = String(records.length).padStart(2, '0');
  const wait = data.next ? daysUntil(data.next.openOn) : 0;
  $('#nextLetterStat').textContent = data.ready ? `${data.ready} ready to read ✦` : data.next ? (wait === 1 ? 'In 1 day' : `In ${wait} days`) : 'Not yet written';
  $('#skyDate').textContent = new Intl.DateTimeFormat('en', { month: 'short', day: '2-digit', year: 'numeric' }).format(new Date()).toUpperCase();
}

function renderSky() {
  refs.sky.replaceChildren();
  refs.lines.replaceChildren();
  const display = sortRecent(records).slice(0, positions.length);
  display.forEach((item, index) => {
    const [x, y] = positions[index];
    const star = document.createElement('button');
    star.type = 'button';
    star.className = 'sky-star';
    star.style.left = `${x}%`;
    star.style.top = `${y}%`;
    star.style.animationDelay = `${(index * .49) % 3}s`;
    star.innerHTML = `<span aria-hidden="true">${categoryInfo[categoryFor(item)].symbol}</span>`;
    star.setAttribute('aria-label', `${item.kind === 'letter' ? 'Letter' : item.category}: ${item.title}`);
    star.title = item.title;
    star.addEventListener('click', () => openView(item.id));
    refs.sky.append(star);
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    path.setAttribute('x1', '50'); path.setAttribute('y1','49'); path.setAttribute('x2',String(x)); path.setAttribute('y2',String(y));
    path.setAttribute('stroke','#e9cdef'); path.setAttribute('stroke-opacity',index % 2 ? '.21' : '.14'); path.setAttribute('stroke-width','.17');
    refs.lines.append(path);
  });
  for (let i = display.length; i < Math.max(9, display.length); i++) {
    const [x,y] = positions[i];
    const star = document.createElement('div');
    star.className = 'sky-star fake';
    star.style.left = `${x}%`; star.style.top = `${y}%`;
    star.style.animationDelay = `${i*.36}s`;
    star.setAttribute('aria-hidden','true');
    star.innerHTML = '<span>✧</span>';
    refs.sky.append(star);
  }
}

function cardMarkup(item) {
  const category = categoryFor(item);
  const theme = categoryInfo[category];
  const locked = !isUnlocked(item);
  const day = item.kind === 'letter' ? item.openOn : item.occurredOn;
  const dateLabel = item.kind === 'letter' ? (locked ? `Opens ${prettyDay(day)}` : `Opened ${prettyDay(day)}`) : prettyDay(day);
  return `<button type="button" class="keepsake-card ${item.kind === 'letter' ? 'letter-card' : ''}" data-id="${escapeHtml(item.id)}" style="--card-halo:${theme.halo};--card-pill:${theme.pill};--card-color:${theme.color}" aria-label="Open ${escapeHtml(item.title)}">
    <div class="card-top"><span class="category-tag"><span class="category-symbol">${theme.symbol}</span>${escapeHtml(category === 'Letters' ? 'Future letter' : category)}</span><span class="card-date">${escapeHtml(prettyDay(day))}</span></div>
    <div class="card-body"><h3>${escapeHtml(item.title)}</h3>${locked ? `<p class="locked-caption">${icon('lock')} A message waiting for ${escapeHtml(prettyDay(day))}.</p>` : `<p>${escapeHtml(item.body)}</p>`}</div>
    <div class="card-bottom"><span>${escapeHtml(dateLabel)}</span><span class="card-arrow" aria-hidden="true">${icon('arrow')}</span></div>
  </button>`;
}

function renderCards() {
  const filtered = filterRecords(records, { term: refs.search.value, category: activeFilter });
  if (!filtered.length) {
    const isSearch = refs.search.value.trim() || activeFilter !== 'All';
    refs.grid.innerHTML = `<div class="empty-state"><div class="empty-orb" aria-hidden="true">${isSearch ? '⌕' : '✳'}</div><h3>${isSearch ? 'No lights found, just yet.' : 'Your universe is waiting.'}</h3><p>${isSearch ? 'Try another search or choose a different filter.' : 'Every lovely thing starts with a single moment.'}</p>${isSearch ? '<button class="button button-soft" id="clearFilters" type="button">Show everything</button>' : '<button class="button button-primary" id="emptyAdd" type="button">Capture your first light</button>'}</div>`;
    $('#clearFilters')?.addEventListener('click', resetFilters);
    $('#emptyAdd')?.addEventListener('click', () => openEditor('moment'));
    return;
  }
  refs.grid.innerHTML = filtered.map(cardMarkup).join('');
  refs.grid.querySelectorAll('[data-id]').forEach(button => button.addEventListener('click', () => openView(button.dataset.id)));
}
function render() {
  if (new URLSearchParams(location.search).get('embed') === '1' && window.__agoraTheme) document.body.dataset.theme = /dark$/.test(window.__agoraTheme) ? 'dusk' : 'dawn';
  renderStats(); renderSky(); renderCards();
}

function resetFilters() {
  activeFilter = 'All';
  refs.search.value = '';
  updateFilterButtons(); renderCards();
}
function updateFilterButtons() {
  $$('[data-filter]').forEach(button => {
    const on = button.dataset.filter === activeFilter;
    button.classList.toggle('selected', on);
    button.setAttribute('aria-pressed',String(on));
  });
}
function setEditorKind(kind) {
  const letter = kind === 'letter';
  refs.kind.value = letter ? 'letter' : 'moment';
  $('#momentFields').classList.toggle('is-hidden',letter);
  $('#letterFields').classList.toggle('is-hidden',!letter);
  $('#entryDate').required = !letter;
  $('#entryOpenDate').required = letter;
  $('#editorEyebrow').textContent = letter ? 'A LETTER THROUGH TIME' : 'A NEW LITTLE LIGHT';
  $('#editorHeading').innerHTML = letter ? 'Dear <em>future you.</em>' : 'Keep this <em>moment.</em>';
  $('#bodyLabel').innerHTML = letter ? 'What would you like to tell yourself? <span>*</span>' : 'Tell the story <span>*</span>';
  $('#entryBody').placeholder = letter ? 'Dear future me, I hope you remember...' : 'Write what you want to remember...';
  $('#saveEntry').innerHTML = `${letter ? 'Seal this letter' : 'Save this light'} ${icon('arrow')}`;
  $$('[data-kind]').forEach(button => {
    const selected = button.dataset.kind === refs.kind.value;
    button.classList.toggle('active',selected);
    button.setAttribute('aria-pressed',String(selected));
  });
}
function openEditor(kind = 'moment', item = null) {
  clearEditorError();
  editingId = item?.id || null;
  refs.form.reset();
  $('#entryDate').value = localDate();
  $('#entryOpenDate').min = item?.kind === 'letter' ? '' : addDays(localDate(),1);
  $('#entryOpenDate').value = addDays(localDate(),30);
  setEditorKind(item?.kind || kind);
  if (item) {
    $('#entryTitle').value = item.title;
    $('#entryBody').value = item.body;
    if (item.kind === 'letter') $('#entryOpenDate').value = item.openOn;
    else { $('#entryDate').value = item.occurredOn; $('#entryCategory').value = item.category; }
  }
  $('#bodyCount').textContent = `${$('#entryBody').value.length} / 5000`;
  refs.editor.showModal();
  $('#entryTitle').focus();
}
function openView(id) {
  const item = records.find(r => r.id === id);
  if (!item) return;
  viewingId = id;
  const locked = !isUnlocked(item);
  $('#viewMeta').textContent = `${categoryInfo[categoryFor(item)].symbol} ${item.kind === 'letter' ? 'A LETTER THROUGH TIME' : item.category.toUpperCase()}`;
  const text = locked ? `<div class="view-lock">${icon('lock')}<strong>Not quite yet.</strong><p>Something lovely is waiting for you on ${escapeHtml(prettyDay(item.openOn))}.<br>Only ${daysUntil(item.openOn)} day${daysUntil(item.openOn) === 1 ? '' : 's'} to go.</p></div>` : `<p>${escapeHtml(item.body)}</p>`;
  $('#viewContent').innerHTML = `<h2 id="viewHeading">${escapeHtml(item.title)}</h2><p class="view-date">${item.kind === 'letter' ? 'For ' : ''}${escapeHtml(prettyDay(item.kind === 'letter' ? item.openOn : item.occurredOn))}</p>${text}`;
  refs.view.showModal();
}

function clearEditorError() {
  const message = $('#editorError');
  if (message) { message.hidden = true; message.textContent = ''; }
  ['entryTitle','entryBody','entryDate','entryOpenDate'].forEach(id => {
    const field = $('#' + id);
    field?.removeAttribute('aria-invalid');
  });
}
function showEditorError(field, message) {
  clearEditorError();
  const region = $('#editorError');
  if (region) { region.textContent = message; region.hidden = false; }
  field?.setAttribute('aria-invalid', 'true');
  field?.focus();
}

function saveEntry(event) {
  event.preventDefault();
  const title = $('#entryTitle').value.trim();
  const body = $('#entryBody').value.trim();
  const kind = refs.kind.value;
  if (!title || !body) {
    showEditorError(!title ? $('#entryTitle') : $('#entryBody'), !title ? 'Add a title before saving.' : 'Add a message before saving.');
    return;
  }
  if (kind === 'moment' && !$('#entryDate').value) {
    showEditorError($('#entryDate'), 'Choose the day you want to remember.');
    return;
  }
  if (kind === 'letter' && !$('#entryOpenDate').value) {
    showEditorError($('#entryOpenDate'), 'Choose a date to open this letter.');
    return;
  }
  const fields = { kind, title, body, category: $('#entryCategory').value, occurredOn: $('#entryDate').value, openOn: $('#entryOpenDate').value };
  const existing = editingId ? records.find(r => r.id === editingId) : null;
  try {
    const record = makeRecord(fields, existing);
    if (existing) records = records.map(item => item.id === record.id ? record : item);
    else records.unshift(record);
    const saved = persist();
    refs.editor.close();
    render();
    notify(!saved ? 'Kept for this session only. Please export a backup.' : kind === 'letter' ? 'Your letter is tucked away for tomorrow. ✦' : 'A little light has been saved. ✦');
  } catch (error) { notify(error.message || 'Could not save that keepsake.'); }
}
function removeEntry() {
  const item = records.find(r => r.id === viewingId);
  if (!item || !window.confirm(`Permanently delete “${item.title}”? This cannot be undone.`)) return;
  records = records.filter(r => r.id !== item.id);
  const saved = persist();
  refs.view.close(); viewingId = null;
  render(); notify(saved ? 'That keepsake was removed.' : 'Removed for this session only. Storage is unavailable.');
}
function exportData() {
  const content = exportBackup(records);
  const blob = new Blob([content], { type:'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `lumen-backup-${localDate()}.json`;
  document.body.append(anchor);
  anchor.click(); anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  notify('Your universe is saved in a JSON backup. Keep it somewhere safe.');
}
async function importData(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  if (file.size > 10_000_000) { notify('That backup is too large (10 MB maximum).'); return; }
  try {
    const incoming = JSON.parse(await file.text());
    const result = mergeImport(records, incoming);
    records = result.records;
    const saved = persist(); render();
    notify(!saved ? 'Restored in this session only. Export a backup to protect your entries.' : `${result.added} ${result.added === 1 ? 'light' : 'lights'} restored. ${result.skipped} skipped as duplicates or invalid.`);
  } catch (error) { notify(error.message || 'That backup could not be read.'); }
}
function setTheme(theme) {
  const night = theme === 'dusk';
  document.body.dataset.theme = night ? 'dusk' : 'dawn';
  $('#themeToggle').innerHTML = icon(night ? 'sun' : 'moon');
  $('#themeToggle').setAttribute('aria-label',night ? 'Switch to day theme' : 'Switch to night theme');
  $('#themeToggle').title = night ? 'Switch to day theme' : 'Switch to night theme';
  $('meta[name="theme-color"]').content = night ? '#1e2135' : '#f7f6f1';
  try { localStorage.setItem(THEME_KEY, night ? 'dusk' : 'dawn'); } catch { /* non-essential */ }
}
function restoreTheme() {
  let stored;
  try { stored = localStorage.getItem(THEME_KEY); } catch { /* private browsing */ }
  setTheme(stored === 'dusk' ? 'dusk' : 'dawn');
}
function updateSpark() {
  const baseIndex = SPARKS.indexOf(dailySpark());
  $('#dailySpark').textContent = SPARKS[(baseIndex + sparkOffset) % SPARKS.length];
}
function bindUI() {
  ['heroAdd','collectionAdd'].forEach(id => $(`#${id}`).addEventListener('click', () => openEditor('moment')));
  ['heroLetter','featureLetter'].forEach(id => $(`#${id}`).addEventListener('click', () => openEditor('letter')));
  $('#themeToggle').addEventListener('click', () => setTheme(document.body.dataset.theme === 'dusk' ? 'dawn' : 'dusk'));
  ['exportTop','exportFooter'].forEach(id => $(`#${id}`).addEventListener('click',exportData));
  $('#importButton').addEventListener('click', () => refs.importInput.click());
  refs.importInput.addEventListener('change',importData);
  $('#anotherSpark').addEventListener('click', () => { sparkOffset = (sparkOffset + 1) % SPARKS.length; updateSpark(); });
  $$('[data-filter]').forEach(button => button.addEventListener('click', () => { activeFilter = button.dataset.filter; updateFilterButtons(); renderCards(); }));
  refs.search.addEventListener('input',renderCards);
  $$('[data-close]').forEach(button => button.addEventListener('click', () => $(`#${button.dataset.close}`).close()));
  $$('[data-kind]').forEach(button => button.addEventListener('click', () => setEditorKind(button.dataset.kind)));
  $('#entryBody').addEventListener('input', () => {
    $('#bodyCount').textContent = `${$('#entryBody').value.length} / 5000`;
    clearEditorError();
  });
  ['entryTitle','entryDate','entryOpenDate'].forEach(id => $('#' + id).addEventListener('input', clearEditorError));
  refs.form.addEventListener('submit',saveEntry);
  $('#editEntry').addEventListener('click', () => {
    const item = records.find(r => r.id === viewingId);
    refs.view.close();
    if (item) openEditor(item.kind,item);
  });
  $('#deleteEntry').addEventListener('click',removeEntry);
  $$('dialog').forEach(dialog => dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
}

bindUI();
restoreTheme();
updateSpark();
render();
// Persist the one-time welcome gift; users can freely edit or delete it.
try { if (localStorage.getItem(STORAGE_KEY) === null) persist(); } catch { /* ephemeral session */ }
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./service-worker.js').catch(() => {}));
}


/* Tell the Echo shell how tall this workspace is when embedded. */
if (new URLSearchParams(location.search).get('embed') === '1' && window.parent !== window) {
  const reportEmbeddedHeight = () => {
    const height = Math.ceil(Math.max(document.documentElement.scrollHeight, document.body.scrollHeight));
    window.parent.postMessage({ type: 'echo:lumen-resize', height }, location.origin);
  };
  if ('ResizeObserver' in window) new ResizeObserver(reportEmbeddedHeight).observe(document.documentElement);
  window.addEventListener('load', reportEmbeddedHeight);
  window.addEventListener('resize', reportEmbeddedHeight);
  requestAnimationFrame(reportEmbeddedHeight);
}

function applyAgoraAppearance(theme, tokens = {}) {
  if (!isTheme(theme)) return;
  const root = document.documentElement;
  const body = document.body;
  const set = (name, value) => {
    if (typeof value !== 'string' || !value.trim()) return;
    root.style.setProperty(name, value.trim());
    body.style.setProperty(name, value.trim());
  };
  const card = tokens.card || {};
  const button = tokens.button || {};
  const input = tokens.input || {};
  const hero = tokens.hero || {};
  set('--page', tokens.canvas);
  set('--ink', tokens.ink);
  set('--ink-2', tokens.softInk || tokens.ink);
  set('--muted', tokens.muted);
  set('--line', tokens.border);
  set('--paper', tokens.surface || card.background);
  set('--cream', tokens.surfaceSoft);
  set('--lilac', tokens.accentSoft);
  set('--peach', tokens.accentSoft);
  set('--accent', tokens.accent);
  set('--accent-soft', tokens.accentSoft);
  set('--agora-primary-text', button.color);
  set('--primary', button.background || tokens.nav);
  set('--shadow', card.shadow || tokens.shadow);
  set('--agora-font-body', tokens.fontBody);
  set('--agora-font-headline', tokens.fontHeadline);
  set('--agora-card-radius', card.radius || tokens.radiusCard);
  set('--agora-control-radius', button.radius || tokens.radiusControl);
  set('--agora-input-radius', input.radius || tokens.radiusInput);
  set('--agora-hero-background', hero.background);
  set('--agora-hero-text', hero.text);
  set('--agora-hero-muted', hero.heroMuted);
  set('--agora-hero-accent', hero.heroAccent);
  set('--agora-hero-glow', hero.brandGlow);
  root.dataset.agoraTheme = theme;
  root.dataset.theme = 'agora-' + theme;
  root.style.colorScheme = tokens.colorScheme === 'dark' ? 'dark' : 'light';
  body.dataset.theme = /dark$/.test(theme) ? 'dusk' : 'dawn';
  body.classList.add('agora-embedded');
  window.__agoraTheme = theme;
  window.__agoraThemeTokens = tokens;
}
window.addEventListener('agora:appearance', event => {
  applyAgoraAppearance(event.detail?.theme, event.detail?.tokens || window.__agoraThemeTokens || {});
});


window.addEventListener('message', event => {
  if (event.origin !== location.origin || event.source !== window.parent) return;
  if (event.data?.type !== 'agora:open-record' || event.data.version !== 1 || typeof event.data.key !== 'string') return;
  const record = records.find(item => item.id === event.data.key);
  if (!record || !isUnlocked(record)) return;
  openView(record.id);
});
