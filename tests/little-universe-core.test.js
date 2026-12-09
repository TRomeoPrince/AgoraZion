import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STORE_KEY, MAX_MEMORIES, CATEGORIES, STARTER_MEMORIES, DEFAULT_LETTER,
  cleanText, validDate, freshArchive, normalizeArchive, newMemory,
  starPosition, escapeHtml, selectNext, buildWorkspaceContext
} from '../little-universe/core.mjs';

test('Little Universe owns a dedicated storage namespace and bounded archive model', () => {
  assert.equal(STORE_KEY, 'little-universe.v1');
  assert.equal(MAX_MEMORIES, 120);
  assert.deepEqual(CATEGORIES, ['joy', 'gratitude', 'courage', 'adventure']);
  const archive = freshArchive();
  assert.equal(archive.version, 1);
  assert.equal(archive.memories.length, STARTER_MEMORIES.length);
  assert.equal(archive.letter, DEFAULT_LETTER);
});

test('archive normalization rejects unsupported formats and safely bounds imported records', () => {
  assert.throws(() => normalizeArchive(null), /not a Little Universe/);
  assert.throws(() => normalizeArchive({ version: 2, memories: [] }), /not a Little Universe/);
  assert.throws(() => normalizeArchive({ version: 1, memories: Array(10001).fill({}) }), /too large/);
  const memories = Array.from({ length: MAX_MEMORIES + 15 }, (_, index) => ({
    id: 'memory-' + index, title: 'Memory ' + index, note: 'A moment worth keeping',
    category: 'gratitude', date: '2026-12-01'
  }));
  const normalized = normalizeArchive({ version: 1, memories });
  assert.equal(normalized.memories.length, MAX_MEMORIES);
  assert.equal(normalized.memories.at(-1).id, 'memory-' + (MAX_MEMORIES - 1));
});

test('archive normalization cleans text, dates, categories and duplicate identifiers', () => {
  const normalized = normalizeArchive({
    version: 1, to: '  Friend  ', from: '  Me  ', letter: '  A letter  ', theme: 'unexpected',
    memories: [
      { id: 'same', title: ' First ', note: ' Note ', category: 'gratitude', date: '2026-12-01' },
      { id: 'same', title: 'Second', note: 'Another note', category: 'invalid', date: '2026-02-30' },
      { id: '', title: 'Third', note: 'Third note', category: 'joy', date: '2028-02-29' },
      { id: 'bad', title: '', note: 'No title' }
    ]
  });
  assert.equal(normalized.to, 'Friend');
  assert.equal(normalized.from, 'Me');
  assert.equal(normalized.letter, 'A letter');
  assert.equal(normalized.theme, 'night');
  assert.equal(normalized.memories.length, 3);
  assert.equal(normalized.memories[0].title, 'First');
  assert.equal(normalized.memories[1].category, 'joy');
  assert.equal(normalized.memories[1].date, '');
  assert.equal(normalized.memories[2].date, '2028-02-29');
  assert.equal(new Set(normalized.memories.map(item => item.id)).size, 3);
});

test('text and date helpers enforce safe, predictable boundaries', () => {
  assert.equal(cleanText('  a\u0000b  '), 'a\u0000b');
  assert.equal(cleanText(12), '');
  assert.equal(validDate('2028-02-29'), '2028-02-29');
  assert.equal(validDate('2026-02-30'), '');
  assert.equal(validDate('tomorrow'), '');
  assert.equal(escapeHtml('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
});

test('new memories are user-authored records with validated fields', () => {
  const memory = newMemory({ title: '  First star ', note: '  A small beginning  ', category: 'courage', date: '2026-12-09' });
  assert.equal(memory.title, 'First star');
  assert.equal(memory.note, 'A small beginning');
  assert.equal(memory.category, 'courage');
  assert.equal(memory.date, '2026-12-09');
  assert.equal(memory.starter, false);
  assert.ok(memory.id.length > 0);
  assert.throws(() => newMemory({ title: '', note: 'No title', category: 'joy' }), /title and a memory/);
});

test('constellation positions are deterministic and bounded within the canvas', () => {
  for (let index = 0; index < 120; index += 1) {
    const position = starPosition(index);
    assert.ok(position.x >= 0 && position.x <= 100);
    assert.ok(position.y >= 0 && position.y <= 100);
    assert.deepEqual(position, starPosition(index));
  }
});

test('next-memory selection handles empty, singleton and repeat-safe collections', () => {
  const memories = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.equal(selectNext('a', [], () => 0), null);
  assert.equal(selectNext('a', [{ id: 'a' }], () => 0), 'a');
  assert.equal(selectNext('a', memories, () => 0), 'b');
  assert.equal(selectNext('a', memories, () => 0.99), 'c');
});

test('workspace context shares only authored memories and uses real line breaks', () => {
  const archive = {
    to: 'Private recipient', from: 'Private sender',
    letter: 'A private gift letter that must never leave this workspace.',
    memories: [
      { id: 'm1', title: 'A kind afternoon', note: 'We walked beneath the trees.', category: 'gratitude', starter: false },
      { id: 'm2', title: 'A brave beginning', note: 'We tried something new together.', category: 'courage', starter: false },
      { id: 'starter', title: 'Starter prompt', note: 'A generic prompt.', category: 'joy', starter: true }
    ]
  };
  const context = buildWorkspaceContext(archive);
  assert.equal(context.searchEntries.length, 2);
  assert.equal(context.searchEntries[0].title, 'A kind afternoon');
  assert.match(context.aiContext, /A kind afternoon/);
  assert.ok(context.aiContext.includes('\\n'), 'AI context entries should be separated by actual newline characters');
  assert.doesNotMatch(context.aiContext, /\\\\n/);
  assert.doesNotMatch(JSON.stringify(context), /private gift letter|Private recipient|Private sender|Starter prompt/);
});
