import test from 'node:test';
import assert from 'node:assert/strict';
import {
  starterData, normalizeData, escapeHtml, safeUrl, formatMoney, sumTransactions,
  monthSeries, getStats, relativeDays, daysTo2030, mergePublicRepos, addActivity
} from '../src/core.js';
import { buildPrompt } from '../src/pages/council.js';
import { renderOverview } from '../src/pages/overview.js';
import { renderProjects } from '../src/pages/projects.js';
import { renderMissions } from '../src/pages/missions.js';
import { renderFinance } from '../src/pages/finance.js';
import { renderVault } from '../src/pages/vault.js';
import { renderCouncil } from '../src/pages/council.js';
import { renderCapsule } from '../src/pages/capsule.js';
import { renderShell } from '../src/layout.js';

test('starts with curated project examples but no fictitious financial activity', () => {
  const d = starterData();
  assert.equal(d.version, 1);
  assert.ok(d.projects.length >= 5);
  assert.equal(d.transactions.length, 0);
  assert.equal(sumTransactions(d.transactions, 'UGX').net, 0);
  assert.ok(d.projects.every(p => p.source === 'starter'));
});

test('normalization preserves valid data and rejects unsupported schema', () => {
  const original = starterData();
  const restored = normalizeData(JSON.parse(JSON.stringify(original)));
  assert.deepEqual(restored.projects, original.projects);
  assert.deepEqual(restored.transactions, original.transactions);
  assert.throws(() => normalizeData({ version: 2 }), /not a supported/);
  assert.throws(() => normalizeData(null), /not a supported/);
});

test('malicious markup and javascript URLs are not permitted in output links', () => {
  assert.equal(escapeHtml('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
  assert.equal(safeUrl('javascript:alert(1)'), '');
  assert.equal(safeUrl('data:text/html,evil'), '');
  assert.equal(safeUrl('https://github.com/TRomeoPrince/Random1').startsWith('https:'), true);
  const d = starterData();
  d.projects[0].name = '<script>alert(1)</script>';
  d.projects[0].repo = 'javascript:alert(1)';
  const normalized = normalizeData(d);
  assert.equal(normalized.projects[0].repo, '');
  const markup = renderProjects(normalized, { search: '', stage: 'All', syncing: false });
  assert.ok(!markup.includes('<script>alert(1)</script>'));
  assert.ok(markup.includes('&lt;script&gt;'));
});

test('currency totals never mix unrelated currencies', () => {
  const tx = [
    { kind: 'income', currency: 'UGX', amount: 500000, date: '2026-12-01' },
    { kind: 'expense', currency: 'UGX', amount: 120000, date: '2026-12-01' },
    { kind: 'income', currency: 'USD', amount: 60, date: '2026-12-01' },
    { kind: 'expense', currency: 'USD', amount: 9.50, date: '2026-11-30' }
  ];
  assert.deepEqual(sumTransactions(tx, 'UGX'), { income: 500000, expenses: 120000, net: 380000, count: 2 });
  assert.deepEqual(sumTransactions(tx, 'USD'), { income: 60, expenses: 9.5, net: 50.5, count: 2 });
  assert.equal(sumTransactions(tx, 'USD', '2026-12').net, 60);
  assert.ok(formatMoney(380000, 'UGX').includes('380,000'));
  assert.equal(monthSeries(tx, 'UGX', 6, new Date(2026, 11, 1)).at(-1).net, 380000);
});

test('record data is bounded and unsupported fields are dropped at the boundary', () => {
  const d = starterData();
  d.projects.push({ id: 'evil', name: 'x'.repeat(300), stage: 'Invalid', progress: 2000, repo: 'data:foo', extra: 'secret' });
  d.transactions.push({ id: 'bad', label: 'Negative', amount: -30, currency: 'USD', kind: 'income', date: '2026-12-01' });
  const n = normalizeData(d);
  const p = n.projects.find(x => x.id === 'evil');
  assert.equal(p.name.length, 90);
  assert.equal(p.stage, 'Unsorted');
  assert.equal(p.progress, 100);
  assert.equal(p.repo, '');
  assert.equal(p.extra, undefined);
  assert.equal(n.transactions.length, 0);
});

test('public GitHub import deduplicates without claiming repositories are live', () => {
  const d = starterData();
  const publicRepos = [
    { name: 'TaskHarbor', description: 'New server description', html_url: 'https://github.com/TRomeoPrince/TaskHarbor', private: false, fork: false },
    { name: 'Random1', description: 'Founder desk', html_url: 'https://github.com/TRomeoPrince/Random1', private: false, fork: false },
    { name: 'Unwanted fork', html_url: 'https://github.com/TRomeoPrince/a-fork', private: false, fork: true },
    { name: 'Hidden', html_url: 'https://github.com/TRomeoPrince/private', private: true, fork: false }
  ];
  const first = mergePublicRepos(d, publicRepos);
  assert.deepEqual(first, { added: 1, updated: 1 });
  const imported = d.projects.find(x => x.name === 'Random1');
  assert.equal(imported.stage, 'Unsorted');
  assert.equal(imported.progress, 0);
  assert.equal(d.projects.find(x => x.id === 'taskharbor').description, 'A microtask marketplace connecting opportunity with action.');
  const second = mergePublicRepos(d, publicRepos);
  assert.equal(second.added, 0);
});

test('missions, notes, capsule, and activity are accounted for accurately', () => {
  const d = starterData();
  const stats = getStats(d);
  assert.equal(stats.projects, d.projects.length);
  assert.equal(stats.openTasks, 3);
  assert.equal(stats.notes, 1);
  addActivity(d, 'Something changed', 'Visible in the activity timeline.');
  assert.equal(d.activity[0].title, 'Something changed');
  assert.equal(daysTo2030(new Date('2029-12-31T12:00:00')), 1);
  assert.equal(relativeDays('2030-01-01', new Date('2030-01-02T12:00:00')), -1);
});

test('AI council produces portable context, not unsupported API claims', () => {
  const p = starterData().projects[0];
  const prompt = buildPrompt('reviewer', p, 'Review backup and recovery logic.');
  assert.match(prompt, /independent code and product reviewer/i);
  assert.match(prompt, /Review backup and recovery logic/);
  assert.match(prompt, /TaskHarbor/);
  assert.match(prompt, /Never claim that changes were made/);
});

test('every major page renders meaningful starter UI without browser-only libraries', () => {
  const d = starterData();
  const ui = { search: '', stage: 'All', noteCategory: 'All', financeCurrency: 'UGX', aiRole: 'builder', aiProject: '', aiInstruction: '', revealLetter: false };
  const pages = [
    renderOverview(d), renderProjects(d, ui), renderMissions(d, ui),
    renderFinance(d, ui), renderVault(d, ui), renderCouncil(d, ui), renderCapsule(d, ui)
  ];
  assert.equal(pages.length, 7);
  for (const markup of pages) assert.ok(markup.length > 300, 'page is empty');
  assert.match(pages[0], /Build what/);
  assert.match(pages[3], /No imaginary profits/);
  assert.match(pages[6], /symbolic, not encryption/i);
});


test('workspace shell provides a skip link, named navigation and correctly announced feedback', () => {
  const data = starterData();
  const baseUi = {
    page: 'overview', sidebarOpen: false, modalContent: '', modalTitle: '',
    commandOpen: false, commandQuery: '', toast: '', toastKind: ''
  };
  const markup = renderShell(data, baseUi, '<h1>Overview</h1>');
  assert.match(markup, /class='skip-link' href='#main-content'/);
  assert.match(markup, /<main id='main-content' tabindex='-1'/);
  assert.match(markup, /<nav class='sidebar-nav' aria-label='Primary navigation'>/);
  assert.match(markup, /aria-label='Open settings'/);

  const success = renderShell(data, { ...baseUi, toast: 'Saved', toastKind: 'success' }, '');
  assert.match(success, /role='status' aria-atomic='true'/);
  const error = renderShell(data, { ...baseUi, toast: 'Storage unavailable', toastKind: 'error' }, '');
  assert.match(error, /role='alert' aria-atomic='true'/);
});
