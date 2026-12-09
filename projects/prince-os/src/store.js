import { STORAGE_KEY, starterData, normalizeData, localDate } from './core.js';

export function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? normalizeData(JSON.parse(raw)) : starterData();
  } catch (error) {
    console.warn('[PRINCE OS] Storage unavailable or malformed; using starter workspace.', error);
    return starterData();
  }
}
export function saveData(data) {
  data.meta.modifiedAt = localDate();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (error) {
    console.warn('[PRINCE OS] Could not persist changes.', error);
    return false;
  }
}
export function exportData(data) {
  const serialized = JSON.stringify(normalizeData(data), null, 2);
  const blob = new Blob([serialized], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'PRINCE_OS_backup_' + localDate() + '.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
}
export async function importData(file) {
  if (!file || file.size > 10 * 1024 * 1024) throw new Error('Select a JSON backup smaller than 10 MB.');
  let parsed;
  try { parsed = JSON.parse(await file.text()); }
  catch (_) { throw new Error('This file does not contain valid JSON.'); }
  return normalizeData(parsed);
}
export function registerOffline() {
  if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./service-worker.js').catch(function () {
        // Offline installation is optional; the app still runs without a service worker.
      });
    });
  }
}
