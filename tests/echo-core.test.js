import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_STATE } from '../src/data.js';
import { THEMES, THEME_LABELS } from '../src/themes.js';
import { WORKSPACES } from '../src/registry.js';
import { snapshotState, diffSnapshots, appendActivity, normalizeActivity, describeActivity, BULK_THRESHOLD, ACTIVITY_LIMIT, COALESCE_MS } from '../src/activity.js';
import { buildIndex, search, scoreEntry, sanitizeExternalEntries, EXTERNAL_LIMIT } from '../src/search.js';
import { buildCommands, rankCommands } from '../src/command.js';

const clone = value => JSON.parse(JSON.stringify(value));
const T0 = '2026-12-08T10:00:00.000Z';

/* ---------- theme labels ---------- */
test('every theme has a display name and nothing extra', () => {
  assert.deepEqual(Object.keys(THEME_LABELS).sort(), [...THEMES].sort());
  for (const label of Object.values(THEME_LABELS)) assert.ok(label.length > 3);
});

/* ---------- activity ---------- */
test('activity derives created, updated, moved and deleted events from state changes', () => {
  const a = clone(DEFAULT_STATE);
  const before = snapshotState(a);
  const b = clone(a);
  b.projects.push({ id: 'p-new', name: 'Orbit Bot', description: '', category: 'Trading', status: 'building', year: '2026' });
  b.ideas[0].stage = b.ideas[0].stage === 'spark' ? 'building' : 'spark';
  b.milestones.pop();
  const events = diffSnapshots(before, snapshotState(b), T0);
  assert.deepEqual(events.map(e => `${e.kind}:${e.action}`).sort(), ['idea:moved', 'milestone:deleted', 'project:created']);
  assert.equal(events.find(e => e.action === 'moved').detail.includes('→'), true);
  assert.equal(diffSnapshots(before, snapshotState(a), T0).length, 0, 'no change, no events');
});

test('activity never names letters and flags bulk changes as one entry', () => {
  const a = clone(DEFAULT_STATE);
  const b = clone(a);
  b.letters.push({ id: 'l1', title: 'Zebra secret plans', unlockAt: '2099-01-01', date: '2026-12-01', text: 'x' });
  const [letter] = diffSnapshots(snapshotState(a), snapshotState(b), T0);
  assert.equal(letter.kind, 'letter');
  assert.equal(letter.subject, '');
  assert.equal(describeActivity(normalizeActivity([{ ...letter, id: 'x' }])[0]), 'A letter was sealed');
  assert.ok(!JSON.stringify(letter).includes('Zebra'));
  const c = clone(a);
  c.projects = []; c.ideas = []; c.milestones = []; c.tools = [];
  const bulk = diffSnapshots(snapshotState(a), snapshotState(c), T0);
  assert.equal(bulk.length, 1);
  assert.equal(bulk[0].kind, 'bulk');
  assert.ok(a.projects.length + a.ideas.length + a.milestones.length + a.tools.length > BULK_THRESHOLD);
});

test('activity log is bounded, newest first, validated and coalesces rapid edits', () => {
  let log = [];
  const ev = (n, action = 'created', at = new Date(Date.parse(T0) + n * 1000).toISOString()) => ({ kind: 'project', action, subject: `P${n}`, detail: '', at });
  for (let i = 0; i < ACTIVITY_LIMIT + 25; i++) log = appendActivity(log, [ev(i)]);
  assert.equal(log.length, ACTIVITY_LIMIT);
  assert.equal(log[0].subject, `P${ACTIVITY_LIMIT + 24}`);
  let edits = appendActivity([], [{ kind: 'idea', action: 'updated', subject: 'X', detail: '', at: T0 }]);
  edits = appendActivity(edits, [{ kind: 'idea', action: 'updated', subject: 'X', detail: '', at: new Date(Date.parse(T0) + COALESCE_MS - 1000).toISOString() }]);
  assert.equal(edits.length, 1, 'two quick edits become one entry');
  edits = appendActivity(edits, [{ kind: 'idea', action: 'updated', subject: 'X', detail: '', at: new Date(Date.parse(T0) + COALESCE_MS * 3).toISOString() }]);
  assert.equal(edits.length, 2, 'a later edit is a new entry');
  assert.deepEqual(normalizeActivity([null, {}, { kind: 'evil', action: 'created', at: T0 }, { kind: 'project', action: 'created', at: 'nope' }, 'x']), []);
  assert.ok(normalizeActivity([{ kind: 'project', action: 'created', subject: 'a'.repeat(500) + '\u0007', at: T0 }])[0].subject.length <= 80);
  assert.ok(normalizeActivity([{ kind: 'project', action: 'created', subject: 'ok', at: T0 }]).every(e => e.source === 'auto'));
});

/* ---------- search ---------- */
test('search indexes shell records and finds them by title and keywords', () => {
  const index = buildIndex(DEFAULT_STATE, { today: '2026-12-08' });
  assert.ok(index.some(e => e.type === 'workspace' && e.route === 'lumen'));
  const gold = search(index, 'gold').map(e => e.title);
  assert.ok(gold.includes('GOLD_AI'));
  assert.deepEqual(search(index, 'zzzznotathing'), []);
  assert.equal(search(index, '').length, 0);
  const exact = search(index, 'gold_ai')[0];
  assert.equal(exact.title, 'GOLD_AI', 'exact/prefix title match ranks first');
  assert.ok(scoreEntry({ title: 'Café Orbit', subtitle: '', keywords: '' }, 'cafe') > 0, 'diacritics fold');
  assert.equal(scoreEntry({ title: 'Alpha', subtitle: '', keywords: 'beta' }, 'alpha gamma'), 0, 'all tokens must match');
});

test('sealed letters are never searchable; unlocked letters are', () => {
  const state = clone(DEFAULT_STATE);
  state.letters.push({ id: 'sealed', title: 'Zebra secret plans', unlockAt: '2099-01-01', date: '2026-12-01', text: 'x' });
  state.letters.push({ id: 'open', title: 'Quokka note', unlockAt: '2020-01-01', date: '2020-01-01', text: 'x' });
  const index = buildIndex(state, { today: '2026-12-08' });
  assert.deepEqual(search(index, 'zebra'), []);
  assert.equal(search(index, 'quokka')[0].open.action, 'read-letter');
});

test('external search contract accepts valid entries and rejects hostile input', () => {
  const ok = sanitizeExternalEntries('lumen', { type: 'agora:search-index', version: 1, entries: [
    { key: 'm1', title: 'A memory', kind: 'memory' },
    { key: 'm1', title: 'duplicate key' },
    { key: '', title: 'no key' },
    { key: 'm2', title: '' },
    { key: 'm3', title: 'Bad kind', kind: '<script>' },
    null, 'string', { key: 'm4', title: 'x'.repeat(500) }
  ] });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.entries.map(e => e.id), ['external:lumen:m1', 'external:lumen:m3', 'external:lumen:m4']);
  assert.equal(ok.entries[1].subtitle.includes('<'), false);
  assert.ok(ok.entries[2].title.length <= 120);
  assert.ok(ok.entries.every(e => e.route === 'lumen' && e.type === 'external' && e.open === null));
  assert.equal(ok.rejected, 5);
  for (const bad of [['nope', { type: 'agora:search-index', version: 1, entries: [] }], ['lumen', { type: 'agora:search-index', version: 2, entries: [] }],
    ['lumen', { type: 'other', version: 1, entries: [] }], ['lumen', { type: 'agora:search-index', version: 1, entries: 'x' }], ['__proto__', { type: 'agora:search-index', version: 1, entries: [] }], ['lumen', null]]) {
    assert.equal(sanitizeExternalEntries(...bad).ok, false);
  }
  const many = sanitizeExternalEntries('lumen', { type: 'agora:search-index', version: 1, entries: Array.from({ length: 5000 }, (_, i) => ({ key: `k${i}`, title: `T${i}` })) });
  assert.equal(many.entries.length, EXTERNAL_LIMIT);
});

/* ---------- commands ---------- */
test('commands cover every navigable workspace, creation actions and every theme', () => {
  const commands = buildCommands();
  const ids = new Set(commands.map(c => c.id));
  for (const w of WORKSPACES.filter(x => x.nav || x.mobile)) assert.ok(ids.has(`go:${w.route}`), `go:${w.route}`);
  for (const theme of THEMES) assert.ok(ids.has(`theme:${theme}`));
  for (const action of ['new-project', 'new-idea', 'new-milestone', 'new-letter', 'new-tool', 'export']) assert.ok(commands.some(c => c.run.action === action), action);
  assert.equal(new Set(commands.map(c => c.id)).size, commands.length, 'ids unique');
  assert.equal(rankCommands(commands, 'cosm')[0].run.dataset.theme, 'cosmic');
  assert.ok(rankCommands(commands, '').every(c => c.group === 'Go to'));
  assert.equal(rankCommands(commands, 'new idea')[0].run.action, 'new-idea');
});
