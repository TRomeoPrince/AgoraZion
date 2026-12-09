import test from 'node:test';
import assert from 'node:assert/strict';
import { search, sanitizeExternalEntries } from '../src/search.js';

test('global search can match opt-in workspace content without exposing it as the title', () => {
  const indexed = sanitizeExternalEntries('lumen', {
    type: 'agora:search-index', version: 1,
    entries: [{ key: 'memory-1', title: 'A small light', subtitle: 'Keepsake', keywords: 'quiet garden reflections from a difficult week', kind: 'memory' }]
  });
  assert.equal(indexed.ok, true);
  assert.equal(indexed.entries[0].title, 'A small light');
  assert.equal(search(indexed.entries, 'difficult week').length, 1);
  assert.equal(search(indexed.entries, 'unrelated phrase').length, 0);
});

test('external workspace search content is bounded and sanitized', () => {
  const indexed = sanitizeExternalEntries('engineering', {
    type: 'agora:search-index', version: 1,
    entries: [{ key: 'project-1', title: 'CONTINUUM', keywords: 'x'.repeat(900) }]
  });
  assert.equal(indexed.entries[0].keywords.length, 600);
});
