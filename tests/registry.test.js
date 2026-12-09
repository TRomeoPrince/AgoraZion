import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { WORKSPACES, NAV_GROUPS, ROUTE_LABELS, isRoute, galaxyWorkspaces } from '../src/registry.js';
import { applyNav, renderSidebarNav, renderMobileNav } from '../src/nav.js';

const read = rel => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

test('registry entries are well formed and unique', () => {
  const routes = WORKSPACES.map(w => w.route);
  assert.equal(new Set(routes).size, routes.length, 'duplicate route');
  const groups = new Set(NAV_GROUPS.map(g => g.id));
  for (const w of WORKSPACES) {
    assert.match(w.route, /^[a-z][a-z0-9-]*$/);
    assert.ok(w.label && typeof w.label === 'string');
    if (w.nav) { assert.ok(groups.has(w.nav.group), `${w.route}: unknown group`); assert.ok(w.nav.label && w.nav.glyph && w.nav.aria); }
    if (w.mobile) assert.ok(w.mobile.label && w.mobile.glyph && w.mobile.aria && Number.isInteger(w.mobile.order));
  }
  const orders = WORKSPACES.filter(w => w.mobile).map(w => w.mobile.order);
  assert.equal(new Set(orders).size, orders.length, 'duplicate mobile order');
  const galaxyOrders = WORKSPACES.filter(w => w.galaxy).map(w => w.galaxy.order);
  assert.equal(new Set(galaxyOrders).size, galaxyOrders.length, 'duplicate galaxy order');
});

test('route validation accepts registered routes only', () => {
  for (const w of WORKSPACES) assert.ok(isRoute(w.route));
  for (const bad of ['', 'nope', '__proto__', 'constructor', undefined, null, 5]) assert.equal(isRoute(bad), false);
  assert.equal(ROUTE_LABELS['prince-ai'], 'PrinceAI · SENTINEL');
});

test('existing routes, titles and planets keep their original values (additions allowed)', () => {
  // Snapshot of the hard-coded values that existed before the registry.
  const oldLabels = { home: 'Overview', universe: 'The Universe', tools: 'Workspace Directory', connect: 'Agora Connect', engineering: 'Engineering Memory', 'prince-os': 'Founder OS', 'prince-ai': 'PrinceAI · SENTINEL', 'little-universe': 'Little Universe', lumen: 'LUMEN · Keepsakes', timeline: 'Time Machine', lab: 'Idea Laboratory', vault: 'Legacy Vault', settings: 'Appearance & Settings' };
  for (const [route, label] of Object.entries(oldLabels)) assert.equal(ROUTE_LABELS[route], label, `label changed for ${route}`);
  const original = [
    { id: 'prince-os', name: 'Founder OS', description: 'Your founder command centre.', color: '#e8a83e', orbit: 1, phase: 0.2 },
    { id: 'engineering', name: 'Engineering Memory', description: 'Architecture, decisions and technical continuity.', color: '#38bdf8', orbit: 1, phase: Math.PI },
    { id: 'lumen', name: 'LUMEN · Keepsakes', description: 'A quiet garden for moments worth keeping.', color: '#eee6d2', orbit: 2, phase: 1.1 },
    { id: 'little-universe', name: 'Little Universe', description: 'Friendship, gratitude and shared memories.', color: '#d58ad8', orbit: 2, phase: 4.2 },
    { id: 'lab', name: 'Idea Laboratory', description: 'Explore ideas, experiments and new possibilities.', color: '#34d399', orbit: 3, phase: 0.1 },
    { id: 'timeline', name: 'Time Machine', description: 'Revisit milestones and the story so far.', color: '#9b8cf4', orbit: 3, phase: 2.45 },
    { id: 'vault', name: 'Legacy Vault', description: 'Keep important words and archives safe.', color: '#c77c42', orbit: 3, phase: 4.45 }
  ];
  const current = galaxyWorkspaces();
  for (const planet of original) assert.deepEqual(current.find(w => w.id === planet.id), planet, `planet changed: ${planet.id}`);
  assert.deepEqual(current.filter(w => original.some(o => o.id === w.id)).map(w => w.id), original.map(o => o.id), 'original planet order changed');
});

test('index.html navigation is generated from the registry (run: npm run sync-nav)', () => {
  const html = read('../index.html');
  assert.equal(applyNav(html), html, 'index.html navigation is out of date; run npm run sync-nav');
});

test('navigation sync keeps CRLF and LF files stable (Windows checkouts use CRLF)', () => {
  const lf = read('../index.html').replace(/\r\n/g, '\n');
  const crlf = lf.replace(/\n/g, '\r\n');
  assert.equal(applyNav(lf), lf, 'LF file changed by sync');
  assert.equal(applyNav(crlf), crlf, 'CRLF file changed by sync');
  assert.ok(!applyNav(crlf).replace(/\r\n/g, '').includes('\n'), 'sync introduced a bare LF into a CRLF file');
});

test('every registered route has a view renderer in app.js', () => {
  const app = read('../src/app.js');
  const views = app.slice(app.indexOf('const views = {'), app.indexOf('}', app.indexOf('const views = {')));
  for (const w of WORKSPACES) {
    assert.ok(views.includes(`'${w.route}':`) || new RegExp(`[{,\\s]${w.route}:`).test(views), `no view for route "${w.route}"`);
  }
});

test('a new registry entry appears in sidebar, mobile nav, galaxy and routes without other edits', () => {
  const extra = {
    route: 'observatory', label: 'Observatory',
    nav: { group: 'knowledge', label: 'Observatory', glyph: '◎', aria: 'Observatory' },
    mobile: { order: 99, label: 'Observe', glyph: '◎', aria: 'Observatory' },
    galaxy: { order: 99, name: 'Observatory', description: 'Test world.', color: '#ffffff', orbit: 3, phase: 1 }
  };
  const list = [...WORKSPACES, extra];
  assert.match(renderSidebarNav(list), /data-nav="observatory"[^>]*>.*<span>Observatory<\/span>/);
  assert.match(renderMobileNav(list), /data-nav="observatory"[^>]*>◎<small>Observe<\/small>/);
  assert.equal(galaxyWorkspaces(list).at(-1).id, 'observatory');
  assert.equal(galaxyWorkspaces().some(w => w.id === 'observatory'), false, 'test entry must not leak into the real registry');
  assert.ok(renderSidebarNav(list).indexOf('observatory') < renderSidebarNav(list).indexOf('CONNECTIONS'), 'placed in its group');
});

test('generated nav keeps accessibility attributes and one active-state hook per route', () => {
  const html = read('../index.html');
  for (const w of WORKSPACES.filter(x => x.nav)) assert.ok(html.includes(`data-nav="${w.route}" aria-label="${w.nav.aria}" title="${w.nav.aria}"`), `sidebar ${w.route}`);
  for (const w of WORKSPACES.filter(x => x.mobile)) assert.ok(html.includes(`data-nav="${w.route}" aria-label="${w.mobile.aria}"`), `mobile ${w.route}`);
});


test('workspace catalog provides complete, truthful discovery metadata for every registered route', async () => {
  const { WORKSPACE_CATALOG, workspaceCatalogEntry, discoverWorkspaces } = await import('../src/registry.js');
  assert.deepEqual(Object.keys(WORKSPACE_CATALOG).sort(), WORKSPACES.map(w => w.route).sort());
  for (const workspace of WORKSPACES) {
    const entry = workspaceCatalogEntry(workspace.route);
    assert.equal(entry.route, workspace.route);
    assert.ok(entry.description.length >= 20, workspace.route + ' description');
    assert.ok(['command', 'workspace', 'knowledge', 'connections', 'system'].includes(entry.category));
    assert.ok(entry.capabilities.length > 0);
    assert.ok(['shell', 'embedded-and-standalone', 'local-service'].includes(entry.launchMode));
    assert.equal(entry.navigable, Boolean(workspace.nav || workspace.mobile));
  }
  assert.equal(workspaceCatalogEntry('not-registered'), null);
  assert.ok(discoverWorkspaces({ capability: 'search-sharing' }).some(item => item.route === 'lumen'));
  assert.equal(discoverWorkspaces().some(item => item.route === 'prince-ai'), false);
  assert.equal(discoverWorkspaces({ includeHidden: true }).some(item => item.route === 'prince-ai'), true);
});
