import test from 'node:test';
import assert from 'node:assert/strict';
import { createUnifiedBackup, validateUnifiedBackup, restoreUnifiedBackup, getBackupStorageKeys } from '../src/workspace-backup.js';
import { DEFAULT_STATE } from '../src/data.js';
import { createArchive } from '../continuum/src/core.js';
import { initialState } from '../continuum/src/demo.js';
import { starterData } from '../prince-os/src/core.js';
import { exportBackup as exportLumenBackup } from '../lumen/src/core.mjs';
import { freshArchive } from '../little-universe/core.mjs';

function memoryStorage(seed = {}) {
  const data = new Map(Object.entries(seed));
  return {
    getItem: key => data.has(key) ? data.get(key) : null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key),
    dump: () => Object.fromEntries(data)
  };
}
function seedStorage() {
  const continuum = initialState();
  const prince = starterData();
  const lumen = [{ id:'lumen_test_001', kind:'moment', category:'Memory', title:'A memory', body:'A saved moment', occurredOn:'2026-12-01', createdAt:'2026-12-01T00:00:00.000Z', updatedAt:'2026-12-01T00:00:00.000Z' }];
  const little = freshArchive();
  return memoryStorage({
    'project-echo:v1': JSON.stringify(DEFAULT_STATE),
    'project-echo:activity:v1': '[]',
    'project-echo:notifications:v1': '{}',
    'agora-zion:privacy:v1': JSON.stringify({ lumen: { search: true, ai: false } }),
    'project-echo:connections:v1': JSON.stringify([{ id:'rel1', title:'TaskHarbor work', from:'prince-os', to:'tools', url:'https://example.com/taskharbor', createdAt:'2026-12-09T00:00:00.000Z' }]),
    'continuum.workspace.v1': createArchive(continuum),
    'continuum.selected.v1': continuum.selectedId || '',
    'continuum.theme.v1': 'light',
    'prince-os:v1': JSON.stringify(prince),
    'lumen.universe.v1': JSON.stringify(lumen),
    'lumen.theme.v1': 'dawn',
    'little-universe.v1': JSON.stringify(little),
    'echo-connect:session:v1': 'must-not-be-included'
  });
}

test('unified backup captures all workspace-native keys and excludes auth sessions', () => {
  const storage = seedStorage();
  const backup = createUnifiedBackup(storage, new Date('2026-12-09T00:00:00.000Z'));
  assert.equal(backup.format, 'agora-zion-unified-backup');
  assert.equal(backup.version, 1);
  assert.equal(Object.keys(backup.entries).length, getBackupStorageKeys().length);
  assert.equal('echo-connect:session:v1' in backup.entries, false);
  assert.equal(backup.workspaces.continuum.included, 3);
  assert.deepEqual(JSON.parse(backup.entries['agora-zion:privacy:v1']).lumen, { search: true, ai: false });
  assert.equal(JSON.parse(backup.entries['project-echo:connections:v1'])[0].id, 'rel1');
  assert.equal(validateUnifiedBackup(backup), backup);
});

test('restore replaces only known workspace keys and preserves unrelated browser data', () => {
  const source = seedStorage();
  const backup = createUnifiedBackup(source);
  const target = memoryStorage({ 'project-echo:v1':'old', 'custom-user-key':'keep-me' });
  const result = restoreUnifiedBackup(backup, target);
  assert.equal(result.restoredKeys, getBackupStorageKeys().length);
  assert.equal(target.getItem('project-echo:v1'), source.getItem('project-echo:v1'));
  assert.equal(target.getItem('prince-os:v1'), source.getItem('prince-os:v1'));
  assert.equal(target.getItem('agora-zion:privacy:v1'), source.getItem('agora-zion:privacy:v1'));
  assert.equal(target.getItem('project-echo:connections:v1'), source.getItem('project-echo:connections:v1'));
  assert.equal(target.getItem('custom-user-key'), 'keep-me');
  assert.equal(target.getItem('echo-connect:session:v1'), null);
});

test('invalid workspace data is rejected before any storage is changed', () => {
  const source = seedStorage();
  const backup = createUnifiedBackup(source);
  backup.entries['prince-os:v1'] = JSON.stringify({ version: 999 });
  const target = memoryStorage({ 'project-echo:v1':'keep-this' });
  assert.throws(() => restoreUnifiedBackup(backup, target), /PRINCE OS/);
  assert.equal(target.getItem('project-echo:v1'), 'keep-this');
});

test('older unified v1 backups without privacy settings remain restorable', () => {
  const backup = createUnifiedBackup(seedStorage());
  delete backup.entries['agora-zion:privacy:v1'];
  delete backup.entries['project-echo:connections:v1'];
  assert.equal(validateUnifiedBackup(backup), backup);
  const target = memoryStorage({ 'agora-zion:privacy:v1': JSON.stringify({ lumen: { search: true, ai: true } }) });
  restoreUnifiedBackup(backup, target);
  assert.equal(target.getItem('agora-zion:privacy:v1'), null);
});

test('rejects unsupported unified backup versions', () => {
  assert.throws(() => validateUnifiedBackup({ format:'agora-zion-unified-backup', version:99, entries:{} }), /supported Agora Zion/);
});

test('LUMEN and Little Universe validators preserve their native backup formats', () => {
  const storage = seedStorage();
  const backup = createUnifiedBackup(storage);
  assert.equal(JSON.parse(backup.entries['lumen.universe.v1']).length, 1);
  assert.equal(JSON.parse(backup.entries['little-universe.v1']).version, 1);
  assert.ok(backup.entries['continuum.workspace.v1'].includes('continuum-workspace'));
});
