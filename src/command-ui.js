/* Command palette UI (ECHO Command + ECHO Search). Accessible combobox/listbox
   pattern inside a native <dialog>; no dependencies. */
import { buildCommands, rankCommands } from './command.js';
import { buildIndex, search } from './search.js';
import { describeActivity } from './activity.js';
import { e } from './ui.js';
import { SHAREABLE_WORKSPACES } from './workspace-privacy.js';

const TYPE_LABEL = { workspace: 'Workspace', project: 'Project', idea: 'Idea', milestone: 'Milestone', tool: 'Tool', letter: 'Letter', external: 'Record' };
const WORKSPACE_SOURCE_LABELS = Object.freeze(Object.fromEntries(SHAREABLE_WORKSPACES.map(item => [item.route, item.label])));

/* External results are always attributed to their registered source workspace.
   The source label is derived from the shell registry, never trusted from iframe data. */
export function resultMeta(entry) {
  const kind = TYPE_LABEL[entry?.type] || 'Record';
  if (entry?.type === 'external') {
    const source = WORKSPACE_SOURCE_LABELS[entry.route] || 'Workspace';
    const detail = entry.subtitle && !entry.subtitle.startsWith(source) ? entry.subtitle : '';
    return [source, detail].filter(Boolean).join(' · ');
  }
  return [kind, entry?.subtitle && entry.type !== 'workspace' ? entry.subtitle.replace(/^[A-Za-z ]+ · /, '') : ''].filter(Boolean).join(' · ');
}

export function initCommandPalette({ getState, getActivity = () => [], getExternal = () => [], go, invoke, openExternalRecord = () => {} }) {
  const dialog = document.querySelector('#command-palette');
  const input = document.querySelector('#palette-input');
  const list = document.querySelector('#palette-list');
  const status = document.querySelector('#palette-status');
  const noop = { open() {}, close() {}, isOpen: () => false };
  if (!dialog || !input || !list || typeof dialog.showModal !== 'function') return noop;

  const commands = buildCommands();
  let items = [];
  let active = 0;

  const sectionsFor = query => {
    const q = query.trim();
    const sections = [];
    const cmds = rankCommands(commands, q, q ? 8 : 6).map(c => ({ key: c.id, title: c.title, meta: q ? c.group : '', run: () => (c.run.type === 'route' ? go(c.run.route) : invoke(c.run.action, c.run.dataset)) }));
    if (q) {
      // Workspaces are already offered as "Open …" commands, so keep them out of record results.
      const records = search([...buildIndex(getState()).filter(r => r.type !== 'workspace'), ...getExternal()], q, 8).map(r => ({
        key: r.id, title: r.title, meta: resultMeta(r),
        run: () => { if (r.type === 'external') { go(r.route); requestAnimationFrame(() => openExternalRecord(r.route, r.id)); } else { go(r.route); if (r.open) requestAnimationFrame(() => invoke(r.open.action, { id: r.open.id })); } }
      }));
      if (cmds.length) sections.push(['Commands', cmds]);
      if (records.length) sections.push(['Results', records]);
    } else {
      sections.push(['Go to', cmds]);
      const recent = getActivity().slice(0, 5).map(a => ({ key: `activity:${a.id}`, title: describeActivity(a), meta: new Date(a.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }), run: () => go(a.workspace) }));
      if (recent.length) sections.push(['Recent activity', recent]);
    }
    return sections;
  };

  const render = () => {
    const sections = sectionsFor(input.value);
    items = sections.flatMap(([, rows]) => rows);
    active = Math.min(active, Math.max(0, items.length - 1));
    let index = 0;
    list.innerHTML = sections.map(([name, rows]) => `<li role="presentation" class="palette-group">${e(name)}</li>${rows.map(row => {
      const i = index++;
      return `<li role="option" id="palette-opt-${i}" class="palette-item${i === active ? ' is-active' : ''}" aria-selected="${i === active}" data-index="${i}"><span class="palette-title">${e(row.title)}</span><span class="palette-meta">${e(row.meta)}</span></li>`;
    }).join('')}`).join('') || '<li role="presentation" class="palette-empty">Nothing matches that yet.</li>';
    input.setAttribute('aria-activedescendant', items.length ? `palette-opt-${active}` : '');
    status.textContent = items.length ? `${items.length} result${items.length === 1 ? '' : 's'}. Use up and down arrows, then Enter.` : 'No results.';
    list.querySelector('.is-active')?.scrollIntoView?.({ block: 'nearest' });
  };

  const close = () => { if (dialog.open) dialog.close(); };
  const open = () => { if (dialog.open) return; input.value = ''; active = 0; dialog.showModal(); render(); input.focus(); };
  const choose = index => { const item = items[index]; if (!item) return; close(); item.run(); };

  input.addEventListener('input', () => { active = 0; render(); });
  input.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!items.length) return;
      active = (active + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      render();
    } else if (event.key === 'Enter') { event.preventDefault(); choose(active); }
  });
  list.addEventListener('click', event => { const row = event.target.closest('[data-index]'); if (row) choose(Number(row.dataset.index)); });
  list.addEventListener('mousemove', event => { const row = event.target.closest('[data-index]'); if (row && Number(row.dataset.index) !== active) { active = Number(row.dataset.index); render(); } });
  dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') { event.preventDefault(); dialog.open ? close() : open(); }
  });
  document.querySelector('#search-button')?.addEventListener('click', open);
  return { open, close, isOpen: () => dialog.open };
}
