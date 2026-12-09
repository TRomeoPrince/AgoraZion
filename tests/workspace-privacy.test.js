import test from 'node:test';
import { buildWorkspaceContext } from '../little-universe/core.mjs';
import assert from 'node:assert/strict';
import {
  SHAREABLE_WORKSPACES, defaultPrivacySettings, normalizePrivacySettings,
  loadPrivacySettings, savePrivacySettings, setPrivacyPermission,
  sanitizeWorkspacePayload, buildAIContext, workspaceRouteForFrame,
  PRIVACY_STORAGE_KEY
} from '../src/workspace-privacy.js';

function memoryStorage(seed = {}) {
  const values = new Map(Object.entries(seed));
  return {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key)
  };
}

test('all workspace sharing permissions default to OFF', () => {
  const defaults = defaultPrivacySettings();
  for (const { route } of SHAREABLE_WORKSPACES) assert.deepEqual(defaults[route], { search: false, ai: false });
});

test('privacy settings are persisted and unknown routes/capabilities are ignored', () => {
  const storage = memoryStorage();
  let settings = loadPrivacySettings(storage);
  settings = setPrivacyPermission(settings, 'lumen', 'search', true);
  settings = setPrivacyPermission(settings, 'lumen', 'ai', true);
  settings = setPrivacyPermission(settings, 'not-a-workspace', 'ai', true);
  assert.equal(savePrivacySettings(settings, storage), true);
  const loaded = loadPrivacySettings(storage);
  assert.deepEqual(loaded.lumen, { search: true, ai: true });
  assert.deepEqual(loaded['little-universe'], { search: false, ai: false });
  assert.ok(storage.getItem(PRIVACY_STORAGE_KEY));
  assert.deepEqual(normalizePrivacySettings({ lumen: { search: 'yes', ai: true } }).lumen, { search: false, ai: true });
});

test('search metadata and AI context are independently permission-gated', () => {
  const payload = {
    type: 'agora:workspace-context', version: 1,
    searchEntries: [{ key: 'm1', title: 'A saved memory', subtitle: 'Keepsake', keywords: 'garden reflections and notes', kind: 'memory' }],
    aiContext: 'Private note body'
  };
  const off = sanitizeWorkspacePayload('lumen', payload, defaultPrivacySettings());
  assert.deepEqual(off, { searchEntries: [], aiContext: '' });
  const settings = setPrivacyPermission(defaultPrivacySettings(), 'lumen', 'search', true);
  const searchOnly = sanitizeWorkspacePayload('lumen', payload, settings);
  assert.equal(searchOnly.searchEntries.length, 1);
  assert.equal(searchOnly.searchEntries[0].keywords, 'garden reflections and notes');
  assert.equal(searchOnly.aiContext, '');
  const both = setPrivacyPermission(settings, 'lumen', 'ai', true);
  assert.equal(sanitizeWorkspacePayload('lumen', payload, both).aiContext, 'Private note body');
});

test('workspace payloads are bounded, cleaned, deduplicated and reject unknown routes', () => {
  const settings = setPrivacyPermission(defaultPrivacySettings(), 'engineering', 'search', true);
  const result = sanitizeWorkspacePayload('engineering', {
    type: 'agora:workspace-context', version: 1,
    searchEntries: [
      { key: 'x', title: 'First\u0000 title', keywords: 'searchable context' },
      { key: 'x', title: 'Duplicate' },
      { key: '', title: 'No key' }
    ],
    aiContext: 'ignored'
  }, settings);
  assert.equal(result.searchEntries.length, 1);
  assert.equal(result.searchEntries[0].title, 'First  title');
  assert.equal(result.searchEntries[0].keywords, 'searchable context');
  assert.equal(sanitizeWorkspacePayload('unknown', {}, settings), null);
});

test('only enabled AI contexts are aggregated and total size is bounded', () => {
  const settings = setPrivacyPermission(defaultPrivacySettings(), 'engineering', 'ai', true);
  const contexts = { engineering: { aiContext: 'Architecture notes' }, lumen: { aiContext: 'Personal notes' } };
  assert.equal(buildAIContext(contexts, settings), '## CONTINUUM\nArchitecture notes');
  assert.ok(buildAIContext({ engineering: { aiContext: 'x'.repeat(12000) } }, settings).length <= 6000);
});

test('iframe identity maps only the registered embedded workspaces', () => {
  assert.equal(workspaceRouteForFrame({ id: 'engineering-frame', dataset: {} }), 'engineering');
  assert.equal(workspaceRouteForFrame({ id: '', dataset: { module: 'lumen' } }), 'lumen');
  assert.equal(workspaceRouteForFrame({ id: '', dataset: { module: 'prince-ai' } }), null);
});


test('Little Universe shares only authored memories, never its private gift letter or recipient details', () => {
  const archive = {
    to: 'Private recipient',
    from: 'Private sender',
    letter: 'A personal letter that must stay inside Little Universe.',
    memories: [
      { id: 'm1', title: 'A kind afternoon', note: 'We walked beneath the trees.', category: 'gratitude', starter: false },
      { id: 'starter-joy', title: 'Starter prompt', note: 'A generic prompt.', category: 'joy', starter: true }
    ]
  };
  const shared = buildWorkspaceContext(archive);
  assert.equal(shared.searchEntries.length, 1);
  assert.equal(shared.searchEntries[0].title, 'A kind afternoon');
  assert.match(shared.aiContext, /A kind afternoon/);
  assert.doesNotMatch(shared.aiContext, /personal letter|Private recipient|Private sender|Starter prompt/);
  assert.doesNotMatch(JSON.stringify(shared.searchEntries), /personal letter|Private recipient|Private sender|Starter prompt/);
});
