/* Unified Agora Zion backup v1.
   The shell packages existing workspace-native localStorage values without
   changing their schemas or moving ownership into the shell. Auth/session keys
   are intentionally excluded. */
import { normalizeState } from './storage.js';
import { normalizeMeta } from './notifications.js';
import { normalizeConnections } from './relations.js';
import { normalizePrivacySettings } from './workspace-privacy.js';
import { importArchive as importContinuumArchive } from '../continuum/src/core.js';
import { normalizeData as normalizePrinceOS } from '../prince-os/src/core.js';
import { normalizeRecord as normalizeLumenRecord } from '../lumen/src/core.mjs';
import { normalizeArchive as normalizeLittleUniverse } from '../little-universe/core.mjs';

export const UNIFIED_BACKUP_FORMAT = 'agora-zion-unified-backup';
export const UNIFIED_BACKUP_VERSION = 1;
export const BACKUP_STORAGE_KEYS = Object.freeze({
  echo: ['project-echo:v1', 'project-echo:activity:v1', 'project-echo:notifications:v1', 'agora-zion:privacy:v1', 'project-echo:connections:v1'],
  continuum: ['continuum.workspace.v1', 'continuum.selected.v1', 'continuum.theme.v1'],
  princeOS: ['prince-os:v1'],
  lumen: ['lumen.universe.v1', 'lumen.theme.v1'],
  littleUniverse: ['little-universe.v1']
});
const ALL_KEYS = Object.freeze(Object.values(BACKUP_STORAGE_KEYS).flat());

const parseJSON = (raw, label) => {
  try { return JSON.parse(raw); }
  catch { throw new Error(label + ' contains invalid JSON.'); }
};

function validateEntries(entries) {
  if (!entries || typeof entries !== 'object' || Array.isArray(entries)) throw new Error('Backup storage entries are missing.');
  for (const key of ALL_KEYS) {
    const optional = key === 'agora-zion:privacy:v1' || key === 'project-echo:connections:v1';
    if (!(key in entries) && !optional) throw new Error('Backup is missing the storage slot: ' + key);
    const raw = entries[key] ?? null;
    if (raw !== null && typeof raw !== 'string') throw new Error('Invalid storage value for ' + key + '.');
  }

  const echo = entries['project-echo:v1'];
  if (echo !== null) normalizeState(parseJSON(echo, 'Agora shell'));
  const activity = entries['project-echo:activity:v1'];
  if (activity !== null && !Array.isArray(parseJSON(activity, 'Activity log'))) throw new Error('Activity log must be an array.');
  const notifications = entries['project-echo:notifications:v1'];
  if (notifications !== null) normalizeMeta(parseJSON(notifications, 'Notification preferences'));
  const privacy = entries['agora-zion:privacy:v1'];
  if (privacy != null) normalizePrivacySettings(parseJSON(privacy, 'Workspace privacy settings'));
  const connections = entries['project-echo:connections:v1'];
  if (connections != null) normalizeConnections(parseJSON(connections, 'Workspace connections'));

  const continuum = entries['continuum.workspace.v1'];
  if (continuum !== null) importContinuumArchive(continuum);
  const selected = entries['continuum.selected.v1'];
  if (selected !== null && selected.length > 200) throw new Error('CONTINUUM selected-project value is invalid.');
  const continuumTheme = entries['continuum.theme.v1'];
  if (continuumTheme !== null && !['light', 'dark'].includes(continuumTheme)) throw new Error('CONTINUUM theme value is invalid.');

  const prince = entries['prince-os:v1'];
  if (prince !== null) normalizePrinceOS(parseJSON(prince, 'PRINCE OS'));

  const lumen = entries['lumen.universe.v1'];
  if (lumen !== null) {
    const records = parseJSON(lumen, 'LUMEN');
    if (!Array.isArray(records) || records.length > 3000 || records.some(record => !normalizeLumenRecord(record))) {
      throw new Error('LUMEN backup contains invalid records.');
    }
  }
  const lumenTheme = entries['lumen.theme.v1'];
  if (lumenTheme !== null && !['dawn', 'dusk'].includes(lumenTheme)) throw new Error('LUMEN theme value is invalid.');

  const little = entries['little-universe.v1'];
  if (little !== null) normalizeLittleUniverse(parseJSON(little, 'Little Universe'));
  return true;
}

export function createUnifiedBackup(storage = globalThis.localStorage, now = new Date()) {
  if (!storage || typeof storage.getItem !== 'function') throw new Error('Browser storage is unavailable.');
  const entries = Object.fromEntries(ALL_KEYS.map(key => [key, storage.getItem(key)]));
  validateEntries(entries);
  return {
    format: UNIFIED_BACKUP_FORMAT,
    version: UNIFIED_BACKUP_VERSION,
    exportedAt: now.toISOString(),
    workspaces: Object.fromEntries(Object.entries(BACKUP_STORAGE_KEYS).map(([id, keys]) => [
      id, { storageKeys: keys.length, included: keys.filter(key => entries[key] !== null).length }
    ])),
    entries
  };
}

export function validateUnifiedBackup(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      input.format !== UNIFIED_BACKUP_FORMAT || input.version !== UNIFIED_BACKUP_VERSION) {
    throw new Error('This is not a supported Agora Zion unified backup.');
  }
  validateEntries(input.entries);
  return input;
}

export function restoreUnifiedBackup(input, storage = globalThis.localStorage) {
  if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function' ||
      typeof storage.removeItem !== 'function') throw new Error('Browser storage cannot restore backups.');
  const backup = validateUnifiedBackup(input);
  const before = Object.fromEntries(ALL_KEYS.map(key => [key, storage.getItem(key)]));
  try {
    for (const key of ALL_KEYS) {
      const value = backup.entries[key] ?? null;
      if (value === null) storage.removeItem(key);
      else storage.setItem(key, value);
    }
  } catch (error) {
    for (const key of ALL_KEYS) {
      try {
        if (before[key] === null) storage.removeItem(key);
        else storage.setItem(key, before[key]);
      } catch { /* best-effort rollback after a storage failure */ }
    }
    throw new Error('Restore failed. The previous browser data was rolled back where possible. ' + (error?.message || ''));
  }
  return { restoredKeys: ALL_KEYS.length, workspaces: Object.keys(BACKUP_STORAGE_KEYS) };
}

export function getBackupStorageKeys() {
  return [...ALL_KEYS];
}
