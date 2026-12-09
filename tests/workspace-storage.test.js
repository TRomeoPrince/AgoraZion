import test from 'node:test';
import assert from 'node:assert/strict';
import { loadWorkspace, saveWorkspace } from '../continuum/src/storage.js';
import { initialState } from '../continuum/src/demo.js';
import { loadData, saveData } from '../prince-os/src/store.js';
import { STORAGE_KEY, starterData } from '../prince-os/src/core.js';

function memoryStorage(seed = {}, failWrites = false) {
  const values = new Map(Object.entries(seed));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) {
      if (failWrites) throw new Error('storage quota exceeded');
      values.set(key, String(value));
    },
    removeItem(key) { values.delete(key); },
    dump() { return Object.fromEntries(values); }
  };
}

function withStorage(storage, callback) {
  const previous = globalThis.localStorage;
  globalThis.localStorage = storage;
  try { return callback(); }
  finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
}

test('CONTINUUM storage round-trips its own archive, selected project and theme', () => {
  const storage = memoryStorage();
  const state = initialState();
  state.theme = 'dark';
  state.selectedId = state.projects[0].id;
  withStorage(storage, () => {
    assert.equal(saveWorkspace(state), true);
    const loaded = loadWorkspace();
    assert.equal(loaded.theme, 'dark');
    assert.equal(loaded.selectedId, state.selectedId);
    assert.deepEqual(loaded.projects, state.projects);
  });
  assert.ok(storage.getItem('continuum.workspace.v1'));
  assert.equal(storage.getItem('prince-os:v1'), null);
});

test('CONTINUUM recovers from a malformed saved archive without overwriting it', () => {
  const storage = memoryStorage({ 'continuum.workspace.v1': '{bad json' });
  const previousWarning = console.warn;
  console.warn = () => {};
  try {
    withStorage(storage, () => {
      const recovered = loadWorkspace();
      assert.ok(Array.isArray(recovered.projects));
      assert.notEqual(recovered.projects.length, 0);
    });
  } finally { console.warn = previousWarning; }
  assert.equal(storage.getItem('continuum.workspace.v1'), '{bad json');
});

test('CONTINUUM reports storage write failures instead of claiming persistence', () => {
  withStorage(memoryStorage({}, true), () => {
    assert.equal(saveWorkspace(initialState()), false);
  });
});

test('PRINCE OS storage round-trips normalized data without touching other namespaces', () => {
  const storage = memoryStorage({ 'unrelated-user-key': 'preserve' });
  const data = starterData();
  withStorage(storage, () => {
    assert.equal(saveData(data), true);
    const loaded = loadData();
    assert.equal(loaded.version, 1);
    assert.deepEqual(loaded.projects, data.projects);
    assert.equal(loaded.meta.modifiedAt.length, 10);
  });
  assert.equal(storage.getItem(STORAGE_KEY) !== null, true);
  assert.equal(storage.getItem('unrelated-user-key'), 'preserve');
  assert.equal(storage.getItem('continuum.workspace.v1'), null);
});

test('PRINCE OS falls back safely on malformed data and reports failed writes', () => {
  const storage = memoryStorage({ [STORAGE_KEY]: '{bad json' }, true);
  const previousWarning = console.warn;
  console.warn = () => {};
  try {
    withStorage(storage, () => {
      const recovered = loadData();
      assert.equal(recovered.version, 1);
      assert.ok(Array.isArray(recovered.projects));
      assert.equal(saveData(starterData()), false);
    });
  } finally { console.warn = previousWarning; }
  assert.equal(storage.getItem(STORAGE_KEY), '{bad json');
});
