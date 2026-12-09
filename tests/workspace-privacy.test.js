import test from 'node:test';
import { buildWorkspaceContext } from '../little-universe/core.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  SHAREABLE_WORKSPACES, defaultPrivacySettings, normalizePrivacySettings,
  loadPrivacySettings, savePrivacySettings, setPrivacyPermission,
  sanitizeWorkspacePayload, buildAIContext, buildWorkspaceIntelligenceContext, applyWorkspacePrivacyRevocation, workspaceRouteForFrame,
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


test('ECHO workspace intelligence includes activity only for AI-enabled workspaces', () => {
  const settings = setPrivacyPermission(defaultPrivacySettings(), 'engineering', 'ai', true);
  const contexts = {
    engineering: { aiContext: 'Architecture overview' },
    lumen: { aiContext: 'Private keepsake notes' }
  };
  const activity = [
    { kind: 'workspace', action: 'updated', workspace: 'engineering', at: '2026-12-09T08:00:00.000Z', subject: 'spoofed label', detail: 'private payload' },
    { kind: 'workspace', action: 'updated', workspace: 'lumen', at: '2026-12-09T08:01:00.000Z' },
    { kind: 'project', action: 'updated', workspace: 'universe', at: '2026-12-09T08:02:00.000Z' }
  ];
  const brief = buildWorkspaceIntelligenceContext(contexts, settings, activity, Date.parse('2026-12-09T09:00:00.000Z'));
  assert.match(brief, /Architecture overview/);
  assert.match(brief, /CONTINUUM: 1 recorded workspace update/);
  assert.doesNotMatch(brief, /spoofed label|private payload|Private keepsake notes|LUMEN|spoofed/);
});

test('ECHO workspace intelligence excludes stale activity and all activity when AI sharing is off', () => {
  const settings = defaultPrivacySettings();
  const activity = [{ kind: 'workspace', action: 'updated', workspace: 'engineering', at: '2026-10-01T08:00:00.000Z' }];
  const brief = buildWorkspaceIntelligenceContext({}, settings, activity, Date.parse('2026-12-09T09:00:00.000Z'));
  assert.equal(brief, '');
});


test('ECHO flags old activity as an attention signal without claiming a project is stalled', () => {
  const settings = setPrivacyPermission(defaultPrivacySettings(), 'engineering', 'ai', true);
  const now = Date.parse('2026-12-09T09:00:00.000Z');
  const activity = [
    { kind: 'workspace', action: 'updated', workspace: 'engineering', at: '2026-11-01T08:00:00.000Z', subject: 'untrusted', detail: 'private text' },
    { kind: 'workspace', action: 'updated', workspace: 'lumen', at: '2026-12-08T08:00:00.000Z' },
    { kind: 'workspace', action: 'updated', workspace: 'prince-os', at: '2026-07-01T08:00:00.000Z' }
  ];
  const brief = buildWorkspaceIntelligenceContext({}, settings, activity, now);
  assert.match(brief, /CONTINUUM: last recorded update was .* days ago/);
  assert.match(brief, /not proof that a project is stalled/);
  assert.doesNotMatch(brief, /LUMEN|PRINCE OS|untrusted|private text/);
});

test('ECHO distinguishes absent activity from an evidenced stalled project', () => {
  const settings = setPrivacyPermission(defaultPrivacySettings(), 'engineering', 'ai', true);
  const brief = buildWorkspaceIntelligenceContext({}, settings, [], Date.parse('2026-12-09T09:00:00.000Z'));
  assert.match(brief, /no workspace activity is recorded in the last 90 days/);
  assert.doesNotMatch(brief, /stalled project|overdue|blocked/);
});


test('embedded workspace bridge providers preserve private-data boundaries', () => {
  const princeOS = fs.readFileSync(new URL('../prince-os/src/app.js', import.meta.url), 'utf8');
  const lumen = fs.readFileSync(new URL('../lumen/app.js', import.meta.url), 'utf8');
  const continuum = fs.readFileSync(new URL('../continuum/src/app.js', import.meta.url), 'utf8');

  const provider = (source, label) => {
    const start = source.indexOf('registerWorkspaceContextProvider(() =>');
    assert.notEqual(start, -1, label + ' must register its context provider');
    const closes = [source.indexOf('}));', start), source.indexOf('});', start)].filter(index => index >= 0);
    assert.ok(closes.length, label + ' provider must be a closed block');
    return source.slice(start, Math.min(...closes));
  };

  const founderContext = provider(princeOS, 'PRINCE OS');
  assert.match(founderContext, /data\.projects/);
  assert.match(founderContext, /data\.tasks/);
  assert.match(founderContext, /data\.notes/);
  assert.doesNotMatch(founderContext, /data\.transactions|data\.settings|data\.finance/);

  const lumenContext = provider(lumen, 'LUMEN');
  assert.match(lumenContext, /records\.filter\(record => isUnlocked\(record\)\)/);
  assert.match(lumenContext, /visible\.map/);
  assert.doesNotMatch(lumenContext, /records\.map/);

  const continuumContext = provider(continuum, 'CONTINUUM');
  assert.match(continuumContext, /state\.projects/);
  assert.match(continuumContext, /project\.notes/);
  assert.match(continuumContext, /project\.capsules/);
});

test('workspace privacy sharing remains opt-in and excludes unsupported routes', () => {
  const defaults = defaultPrivacySettings();
  for (const route of ['engineering', 'prince-os', 'lumen', 'little-universe']) {
    assert.deepEqual(defaults[route], { search: false, ai: false });
  }
  assert.equal(defaults['prince-ai'], undefined);
  assert.equal(defaults['sentinel'], undefined);
});


test('revoking workspace sharing immediately clears the corresponding shell caches', () => {
  const permissions = setPrivacyPermission(defaultPrivacySettings(), 'lumen', 'search', true);
  const both = setPrivacyPermission(permissions, 'lumen', 'ai', true);
  const contexts = { lumen: { searchEntries: [{ key: 'k', title: 'A record' }], aiContext: 'Private context' } };
  const index = new Map([['lumen', [{ id: 'external:lumen:k' }]]]);

  const searchOnly = setPrivacyPermission(both, 'lumen', 'ai', false);
  assert.equal(applyWorkspacePrivacyRevocation('lumen', searchOnly, contexts, index), true);
  assert.equal(contexts.lumen.aiContext, '');
  assert.equal(contexts.lumen.searchEntries.length, 1);
  assert.equal(index.has('lumen'), true);

  const neither = setPrivacyPermission(searchOnly, 'lumen', 'search', false);
  assert.equal(applyWorkspacePrivacyRevocation('lumen', neither, contexts, index), true);
  assert.equal(Object.hasOwn(contexts, 'lumen'), false);
  assert.equal(index.has('lumen'), false);
  assert.equal(applyWorkspacePrivacyRevocation('prince-ai', neither, contexts, index), false);
});
