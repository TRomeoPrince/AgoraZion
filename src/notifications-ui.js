/* Notification centre UI: topbar bell with an unread badge and a native dialog. */
import { buildNotifications, unreadCount, markAllRead, markNotificationRead, loadMeta, persistMeta, normalizeMeta } from './notifications.js';
import { todayISO } from './storage.js';
import { e } from './ui.js';

const KIND_LABEL = { activity: 'Activity', letter: 'Letter', backup: 'Backup' };

export function initNotifications({ getActivity, getLetters, go, invoke }) {
  const button = document.querySelector('#notify-button');
  const badge = document.querySelector('#notify-count');
  const dialog = document.querySelector('#notifications');
  const list = document.querySelector('#notify-list');
  const readBtn = document.querySelector('#notify-read');
  const noop = { refresh() {}, recordExport() {} };
  if (!button || !badge || !dialog || !list || typeof dialog.showModal !== 'function') return noop;

  let meta = loadMeta(localStorage);
  let items = [];
  const compute = () => { items = buildNotifications({ activity: getActivity(), letters: getLetters(), meta, now: new Date(), today: todayISO() }); return items; };

  const paintBadge = () => {
    const n = unreadCount(items);
    badge.textContent = n > 9 ? '9+' : String(n);
    badge.hidden = n === 0;
    button.setAttribute('aria-label', n ? `Notifications, ${n} unread` : 'Notifications');
  };
  const render = () => {
    compute();
    list.innerHTML = items.map((n, i) => `<li><button type="button" class="notify-item${n.unread ? ' is-unread' : ''}${n.importance === 'attention' ? ' is-attention' : ''}" data-index="${i}"><span class="notify-kind">${e(KIND_LABEL[n.kind])}${n.unread ? '<span class="visually-hidden"> (unread)</span>' : ''}</span><span class="notify-title">${e(n.title)}</span>${n.detail ? `<span class="notify-detail">${e(n.detail)}</span>` : ''}</button></li>`).join('')
      || '<li class="notify-empty">You are all caught up.</li>';
    dialog.querySelectorAll('[data-pref]').forEach(box => { box.checked = meta.prefs[box.dataset.pref]; });
    paintBadge();
  };
  const save = () => persistMeta(localStorage, meta);
  const close = () => { if (dialog.open) dialog.close(); };

  button.addEventListener('click', () => { render(); dialog.showModal(); });
  dialog.addEventListener('close', () => { render(); });
  dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
  readBtn?.addEventListener('click', () => { meta = markAllRead(meta, compute()); save(); render(); });
  dialog.addEventListener('change', event => {
    const box = event.target.closest('[data-pref]');
    if (!box) return;
    meta = normalizeMeta({ ...meta, prefs: { ...meta.prefs, [box.dataset.pref]: box.checked } });
    save(); render();
  });
  list.addEventListener('click', event => {
    const row = event.target.closest('[data-index]');
    const item = row && items[Number(row.dataset.index)];
    if (!item) return;
    meta = markNotificationRead(meta, item.id);
    save();
    close();
    render();
    if (item.action) invoke(item.action); else if (item.route) go(item.route);
  });
  compute(); paintBadge();
  return {
    refresh() { compute(); paintBadge(); },
    recordExport() { meta = normalizeMeta({ ...meta, lastExportAt: new Date().toISOString() }); save(); compute(); paintBadge(); }
  };
}
