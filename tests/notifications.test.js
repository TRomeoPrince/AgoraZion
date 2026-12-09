import test from 'node:test';
import assert from 'node:assert/strict';
import { buildNotifications, unreadCount, markAllRead, markNotificationRead, normalizeMeta, loadMeta, persistMeta, NOTIFY_KEY, MAX_READ_IDS, MAX_ACTIVITY, BACKUP_REMIND_DAYS } from '../src/notifications.js';

const NOW = new Date('2026-12-08T10:00:00.000Z');
const TODAY = '2026-12-08';
const act = (n, extra = {}) => ({ id: `a${n}`, kind: 'idea', action: 'created', subject: `Idea ${n}`, detail: '', at: new Date(NOW.getTime() - n * 60000).toISOString(), workspace: 'lab', source: 'auto', ...extra });
const build = (over = {}) => buildNotifications({ activity: [], letters: [], meta: {}, now: NOW, today: TODAY, ...over });
const daysAgo = n => new Date(NOW.getTime() - n * 86400000).toISOString();

test('recent activity becomes unread notifications, bounded, and reads clear until new activity', () => {
  const activity = Array.from({ length: 20 }, (_, i) => act(i));
  let list = build({ activity, meta: { lastExportAt: daysAgo(1) } });
  assert.equal(list.filter(n => n.kind === 'activity').length, MAX_ACTIVITY);
  assert.equal(unreadCount(list), MAX_ACTIVITY);
  const meta = markAllRead({ lastExportAt: daysAgo(1) }, list);
  list = build({ activity, meta });
  assert.equal(unreadCount(list), 0);
  list = build({ activity: [act(-5, { id: 'fresh' }), ...activity], meta });
  assert.equal(unreadCount(list), 1, 'only the new event is unread');
});

test('letters notify only when recently unlocked, and are never named', () => {
  const letters = [
    { id: 'today', title: 'Zebra secret plans', date: '2026-10-01', unlockAt: '2026-12-08', createdBy: 'you' },
    { id: 'recent', title: 'Quokka note', date: '2026-10-01', unlockAt: '2026-12-03', createdBy: 'you' },
    { id: 'old', title: 'Ancient', date: '2026-01-01', unlockAt: '2026-11-01', createdBy: 'you' },
    { id: 'sealed', title: 'Future', date: '2026-10-01', unlockAt: '2099-01-01', createdBy: 'you' },
    { id: 'tomorrow', title: 'Tomorrow', date: '2026-10-01', unlockAt: '2026-12-09', createdBy: 'you' },
    { id: 'gift', title: 'Built-in gift', date: '2026-12-08', unlockAt: '2026-12-08', createdBy: 'echo' },
    { id: 'sameday', title: 'Written and opened today', date: '2026-12-08', unlockAt: '2026-12-08', createdBy: 'you' },
    { id: 'giftdated', title: 'Echo letter with past date', date: '2026-10-01', unlockAt: '2026-12-08', createdBy: 'echo' },
    { title: 'no id', date: '2026-10-01', unlockAt: '2026-12-08' }, null, { id: 'bad', unlockAt: 42 }
  ];
  const list = build({ letters });
  assert.deepEqual(list.map(n => n.id).sort(), ['letter:recent', 'letter:today']);
  const text = JSON.stringify(list);
  for (const secret of ['Zebra', 'Quokka', 'Ancient', 'Future', 'gift', 'Written']) assert.ok(!text.includes(secret), `${secret} leaked`);
  assert.equal(list.find(n => n.id === 'letter:today').detail, 'Unlocked today');
  assert.match(list.find(n => n.id === 'letter:recent').detail, /5 days ago/);
});

test('backup reminder: only after the person has made changes, and not within the interval', () => {
  assert.equal(build({ activity: [] }).filter(n => n.kind === 'backup').length, 0, 'fresh users are not nagged');
  const never = build({ activity: [act(1)] }).find(n => n.kind === 'backup');
  assert.match(never.detail, /not downloaded a backup yet/);
  assert.equal(never.action, 'export');
  assert.equal(build({ activity: [act(1)], meta: { lastExportAt: daysAgo(3) } }).filter(n => n.kind === 'backup').length, 0);
  const stale = build({ activity: [act(1)], meta: { lastExportAt: daysAgo(BACKUP_REMIND_DAYS + 6) } }).find(n => n.kind === 'backup');
  assert.match(stale.detail, /20 days ago/);
});

test('a dismissed backup reminder returns in a later cycle, and exporting clears it', () => {
  const base = { activity: [act(1)] };
  const first = build({ ...base }).find(n => n.kind === 'backup');
  const meta = markAllRead({}, [first]);
  assert.equal(build({ ...base, meta }).find(n => n.kind === 'backup').unread, false);
  const later = buildNotifications({ ...base, letters: [], meta, now: new Date(NOW.getTime() + 15 * 86400000), today: '2026-12-23' }).find(n => n.kind === 'backup');
  assert.equal(later.unread, true, 'a new cycle is a new reminder');
  assert.equal(build({ ...base, meta: { ...meta, lastExportAt: NOW.toISOString() } }).filter(n => n.kind === 'backup').length, 0);
});

test('each kind can be switched off and attention items sort first', () => {
  const letters = [{ id: 'l', date: '2026-10-01', unlockAt: TODAY, createdBy: 'you' }];
  const all = build({ activity: [act(1)], letters });
  assert.deepEqual([...new Set(all.map(n => n.kind))].sort(), ['activity', 'backup', 'letter']);
  const lastAttention = all.map(n => n.importance).lastIndexOf('attention');
  const firstNormal = all.map(n => n.importance).indexOf('normal');
  assert.ok(lastAttention < firstNormal, 'every attention item precedes every normal item');
  assert.equal(all[0].importance, 'attention');
  assert.equal(all.at(-1).kind, 'activity');
  for (const kind of ['activity', 'letter', 'backup']) {
    const muted = build({ activity: [act(1)], letters, meta: { prefs: { [kind]: false } } });
    assert.ok(!muted.some(n => n.kind === kind), `${kind} not muted`);
    assert.ok(muted.length === all.length - all.filter(n => n.kind === kind).length);
  }
});

test('stored notification state is validated and bounded; storage failures are harmless', () => {
  const hostile = normalizeMeta({ lastExportAt: 'nope', read: [1, null, 'ok', 'x'.repeat(500), ...Array.from({ length: 1000 }, (_, i) => `id${i}`)], prefs: { activity: 'yes', letter: false } });
  assert.equal(hostile.lastExportAt, '');
  assert.ok(hostile.read.length <= MAX_READ_IDS && hostile.read.every(id => typeof id === 'string' && id.length <= 120));
  assert.equal(hostile.prefs.letter, false);
  assert.equal(hostile.prefs.activity, true, 'only an explicit false disables a kind');
  for (const junk of [null, undefined, 'x', 5, []]) assert.deepEqual(normalizeMeta(junk).prefs, { activity: true, letter: true, backup: true });
  const store = new Map();
  const storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  assert.ok(persistMeta(storage, { lastExportAt: NOW.toISOString(), read: ['a'] }));
  assert.equal(loadMeta(storage).read[0], 'a');
  store.set(NOTIFY_KEY, '{broken');
  assert.deepEqual(loadMeta(storage).read, []);
  assert.equal(persistMeta({ setItem() { throw new Error('quota'); } }, {}), false);
});


test('opening and closing the notification centre does not silently mark everything read', () => {
  const baseMeta = { lastExportAt: daysAgo(1) };
  const list = build({ activity: [act(1), act(2)], meta: baseMeta });
  const untouched = normalizeMeta(baseMeta);
  assert.equal(unreadCount(list), 2);
  assert.deepEqual(untouched.read, []);
  const oneRead = markNotificationRead(untouched, list[0].id);
  assert.deepEqual(oneRead.read, [list[0].id]);
  assert.equal(unreadCount(build({ activity: [act(1), act(2)], meta: oneRead })), 1);
  assert.deepEqual(markNotificationRead(oneRead, ''), oneRead);
});
