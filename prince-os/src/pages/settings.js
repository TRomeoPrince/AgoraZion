import { icon } from '../icons.js';
import { escapeHtml as E, STORAGE_KEY } from '../core.js';
import { sectionHeader, field, selectField } from '../layout.js';

export function renderSettings(data) {
  let bytes = 0;
  try { bytes = new Blob([localStorage.getItem(STORAGE_KEY) || '']).size; } catch (_) {}
  const size = bytes < 1024 ? bytes + ' B' : (bytes / 1024).toFixed(1) + ' KB';
  return sectionHeader('YOUR WORKSPACE', 'Settings & ownership', 'Control your identity, appearance, and data. Your future does not belong to a subscription.') +
    "<div class='settings-grid'><section class='panel settings-panel'><div class='panel-heading'><div><span class='eyebrow'>PROFILE</span><h2>Make it yours</h2></div>" +
    icon('settings', 20) + "</div><form data-form='settings' class='stack-form'>" +
    field('Preferred name', 'founder', data.settings.founder, { required: true, max: 60 }) +
    field('GitHub username for public import', 'github', data.settings.github, { required: true, max: 60 }) +
    selectField('Preferred journal currency', 'currency', data.settings.currency, ['UGX','USD']) +
    selectField('Appearance', 'theme', data.settings.theme, [{ value: 'dark', label: 'Midnight' }, { value: 'light', label: 'Daylight' }]) +
    "<button class='btn btn-primary' type='submit'>" + icon('check', 16) + " Save preferences</button></form></section>" +
    "<section class='panel settings-panel'><div class='panel-heading'><div><span class='eyebrow'>PORTABILITY</span><h2>Own your information</h2></div>" +
    icon('shield', 20) + "</div><p class='settings-copy'>Export every project, task, journal entry, note and milestone into a readable JSON file. Import it into this app later, on another device or after changing AI subscriptions.</p>" +
    "<div class='export-visual'><div class='export-icon'>" + icon('folder', 28) + "</div><div><strong>Local workspace</strong><span>" +
    E(size) + " currently stored in this browser</span></div>" + icon('checkcircle', 18) + "</div>" +
    "<div class='settings-buttons'><button class='btn btn-primary' data-action='export'>" + icon('download', 16) + " Export backup</button>" +
    "<button class='btn btn-ghost' data-action='import'>" + icon('upload', 16) + " Import backup</button></div>" +
    "<p class='settings-hint'>Import replaces this device's workspace. Export first to preserve a recoverable copy.</p></section></div>" +
    "<section class='panel privacy-panel'><div><span class='privacy-icon'>" + icon('lock', 22) + "</span><div><span class='eyebrow'>PRIVACY BY DESIGN</span>" +
    "<h2>No account. No paid API. No tracking scripts.</h2><p>Core data stays in browser localStorage, not on a remote server. Clearing browser storage or switching devices can erase it unless you export a backup. Avoid storing passwords, account tokens or sensitive financial credentials.</p></div></div>" +
    "<div class='privacy-details'><span>" + icon('check', 15) + " Static hosting</span><span>" + icon('check', 15) + " Portable JSON</span>" +
    "<span>" + icon('check', 15) + " Optional public GitHub read</span></div></section>" +
    "<section class='danger-area'><div><strong>Start fresh</strong><p>Erase the local workspace on this device and restore the starter data. Export your backup first.</p></div>" +
    "<button class='btn btn-danger-outline' data-action='reset'>" + icon('trash', 16) + " Reset local workspace</button></section>";
}
