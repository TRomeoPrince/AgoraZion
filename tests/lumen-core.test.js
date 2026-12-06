import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, CATEGORIES, dailySpark, daysUntil, escapeHtml, exportBackup, filterRecords, isUnlocked, localDate, makeRecord, mergeImport, nextLetter, normalizeRecord, safeText, stats, validDay } from '../lumen/src/core.mjs';

const now = new Date('2026-12-01T13:00:00+03:00');
const today = '2026-12-01';
const moment = () => makeRecord({kind:'moment',title:'A first memory',body:'Saved for later',category:'Gratitude',occurredOn:today},null,now);
const letter = () => makeRecord({kind:'letter',title:'Dear tomorrow',body:'A secret note',openOn:'2027-01-01'},null,now);

test('local date uses local fields; UTC day helpers are date-safe', () => {
  assert.equal(localDate(new Date(2026, 11, 1, 23, 0)), '2026-12-01');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(daysUntil('2026-12-03',today),2);
});
test('rejects impossible dates and unsafe records', () => {
  assert.equal(validDay('2026-02-30'), false);
  assert.equal(validDay('2028-02-29'), true);
  assert.equal(validDay('something'), false);
  assert.equal(normalizeRecord({kind:'moment'}), null);
});
test('creates normalized moments and scheduled letters', () => {
  const a = moment(), b = letter();
  assert.equal(a.category,'Gratitude');
  assert.ok(a.id.length >= 8);
  assert.equal(b.openOn,'2027-01-01');
  assert.throws(()=>makeRecord({kind:'letter',title:'No',body:'No',openOn:today},null,now),/future/);
});
test('locked letters do not reveal body to search, and later unlock', () => {
  const a=moment(),b=letter();
  assert.equal(isUnlocked(b,today),false);
  assert.equal(isUnlocked(b,'2027-01-01'),true);
  assert.equal(filterRecords([a,b],{term:'secret'},today).length,0);
  assert.equal(filterRecords([a,b],{term:'secret'},'2027-01-01').length,1);
  assert.equal(filterRecords([a,b],{category:'Gratitude'},today).length,1);
});
test('statistics and upcoming letter', () => {
  const a=moment(),b=letter();
  assert.deepEqual(stats([a,b],today),{moments:1,letters:1,ready:0,next:b});
  assert.equal(nextLetter([a,b],'2027-01-02'),null);
});
test('backup import merges, validates and deduplicates safely', () => {
  const a=moment(),b=letter();
  const backup=JSON.parse(exportBackup([a,b],now));
  const {records,added,skipped}=mergeImport([a],backup);
  assert.equal(added,1);assert.equal(skipped,1);assert.equal(records.length,2);
  assert.throws(()=>mergeImport([],{version:2,records:[]}),/unsupported/);
  assert.throws(()=>mergeImport([],{version:1,records:{}}),/not a LUMEN/);
  assert.throws(()=>mergeImport([],{version:1,records:Array(3001).fill({})}),/too many/);
});
test('text utilities avoid HTML injection and control characters', () => {
  assert.equal(escapeHtml(`<img src="x" onerror='alert(1)'>&`), '&lt;img src=&quot;x&quot; onerror=&#39;alert(1)&#39;&gt;&amp;');
  assert.equal(safeText(' a\u0000b '), 'ab');
  assert.ok(CATEGORIES.includes('Keepsake'));
});
test('daily sparks are deterministic for a date',()=>{
  assert.equal(dailySpark(today),dailySpark(today));
  assert.ok(dailySpark(today).length > 10);
});
