import test from 'node:test';
import assert from 'node:assert/strict';
import { CONNECTION_KEY, createConnection, normalizeConnections, loadConnections, persistConnections } from '../src/relations.js';

const now = '2026-12-09T08:00:00.000Z';
const valid = { id: 'link1', title: 'TaskHarbor launch', from: 'prince-os', to: 'tools', url: 'https://example.com/task', createdAt: now };

test('creates a cross-space link without embedding workspace content', () => {
  const item = createConnection({ title: 'TaskHarbor launch', from: 'prince-os', to: 'tools', url: 'https://example.com/task' }, () => 'id1', () => now);
  assert.deepEqual(item, { ...valid, id: 'id1' });
  assert.equal(Object.hasOwn(item, 'content'), false);
  assert.equal(Object.hasOwn(item, 'record'), false);
});

test('rejects invalid routes, same-space links and unsafe URLs', () => {
  for (const input of [
    { title: 'x', from: 'unknown', to: 'tools' },
    { title: 'x', from: 'tools', to: 'tools' },
    { title: 'x', from: 'tools', to: 'lumen', url: 'javascript:alert(1)' }
  ]) assert.throws(() => createConnection(input));
});

test('normalizes and bounds stored links, rejecting malformed entries', () => {
  const list = normalizeConnections([valid, { ...valid, id: 'bad', url: 'javascript:alert(1)' }, null, { ...valid, id: 'same', from: 'unknown' }]);
  assert.deepEqual(list, [valid]);
});

test('storage failures and corrupt data are harmless', () => {
  const map = new Map();
  const storage = { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) };
  assert.equal(persistConnections(storage, [valid]), true);
  assert.deepEqual(loadConnections(storage), [valid]);
  assert.equal(map.has(CONNECTION_KEY), true);
  map.set(CONNECTION_KEY, '{bad');
  assert.deepEqual(loadConnections(storage), []);
  assert.equal(persistConnections({ setItem() { throw Error('quota'); } }, [valid]), false);
});
