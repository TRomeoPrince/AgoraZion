import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STORE_KEY as LITTLE_UNIVERSE_KEY } from '../little-universe/core.mjs';
import { STORAGE_KEY as PRINCE_OS_KEY } from '../prince-os/src/core.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const exists = relative => fs.existsSync(path.join(root, relative));

test('every embedded workspace route resolves to a real standalone entry point', () => {
  const app = read('src/app.js');
  const entries = [
    ['engineering', 'continuum/index.html', 'continuum/src/app.js'],
    ['prince-os', 'prince-os/index.html', 'prince-os/src/app.js'],
    ['lumen', 'lumen/index.html', 'lumen/app.js'],
    ['little-universe', 'little-universe/index.html', 'little-universe/app.mjs']
  ];
  for (const [route, htmlPath, scriptPath] of entries) {
    assert.ok(app.includes(`#/${route}`) || app.includes(`route: '${route}'`) || app.includes(`data-module="${route}"`), `${route} is not referenced by the shell`);
    assert.ok(exists(htmlPath), `${route} standalone HTML is missing`);
    assert.ok(exists(scriptPath), `${route} application entry point is missing`);
    const html = read(htmlPath);
    assert.ok(html.includes(scriptPath.split('/').at(-1)), `${route} HTML does not reference its application script`);
  }
});

test('embedded workspace applications keep their native storage namespaces distinct', () => {
  const continuum = read('continuum/src/storage.js');
  const lumen = read('lumen/app.js');
  const continuumKey = continuum.match(/const KEY = ['"]([^'"]+)['"]/ )?.[1];
  const lumenKey = lumen.match(/const STORAGE_KEY = ['"]([^'"]+)['"]/ )?.[1];
  const keys = [continuumKey, PRINCE_OS_KEY, lumenKey, LITTLE_UNIVERSE_KEY];
  assert.deepEqual(keys, [
    'continuum.workspace.v1',
    'prince-os:v1',
    'lumen.universe.v1',
    'little-universe.v1'
  ]);
  assert.equal(new Set(keys).size, keys.length, 'workspace storage namespaces must not overlap');
});

test('each embedded workspace keeps its own service-worker and bridge integration', () => {
  const checks = [
    ['continuum/index.html', 'continuum/src/app.js', 'continuum/src/app.js'],
    ['prince-os/index.html', 'prince-os/src/app.js', 'prince-os/src/app.js'],
    ['lumen/index.html', 'lumen/app.js', 'lumen/app.js'],
    ['little-universe/index.html', 'little-universe/app.mjs', 'little-universe/app.mjs']
  ];
  for (const [htmlPath, scriptPath] of checks) {
    const html = read(htmlPath);
    const app = read(scriptPath);
    assert.ok(html.includes(scriptPath.split('/').at(-1)), `${htmlPath} must launch ${scriptPath}`);
    assert.match(app, /workspace-bridge\.js/, `${scriptPath} must use the permissioned Agora bridge`);
  }
  assert.ok(exists('prince-os/service-worker.js'));
  assert.ok(exists('lumen/service-worker.js'));
  assert.ok(exists('little-universe/sw.js'));
});

test('approved imported project copies remain separate from embedded workspace directories', () => {
  const pairs = [
    ['projects/continuum/README.md', 'continuum/README.md'],
    ['projects/prince-os/README.md', 'prince-os/README.md'],
    ['projects/memory/lumen/README.md', 'lumen/README.md'],
    ['projects/sentinel/README.md', 'src/princeai-bridge.js']
  ];
  for (const [imported, embedded] of pairs) {
    assert.ok(exists(imported), `approved imported project copy missing: ${imported}`);
    assert.ok(exists(embedded), `expected embedded integration path missing: ${embedded}`);
  }
  assert.ok(exists('projects/memory/glowkeep/README.md'));
});


test('embedded workspaces validate shell-to-record navigation messages', () => {
  const applications = [
    { name: 'CONTINUUM', path: 'continuum/src/app.js' },
    { name: 'PRINCE OS', path: 'prince-os/src/app.js' },
    { name: 'LUMEN', path: 'lumen/app.js' },
    { name: 'Little Universe', path: 'little-universe/app.mjs' }
  ];
  for (const workspace of applications) {
    const source = read(workspace.path);
    assert.match(source, /event\.origin !== location\.origin/, workspace.name + ' must reject cross-origin messages');
    assert.match(source, /event\.source !== window\.parent/, workspace.name + ' must accept messages only from the parent shell');
    assert.match(source, /agora:open-record/, workspace.name + ' must handle approved record navigation');
    assert.match(source, /event\.data(?:\?\.)?\.version\s*(?:===|!==)\s*1/, workspace.name + ' must validate the bridge message version');
    assert.match(source, /typeof event\.data\.key\s*(?:===|!==)\s*['"]string['"]/, workspace.name + ' must validate the record key type');
  }
  assert.match(read('lumen/app.js'), /!record \|\| !isUnlocked\(record\)/, 'LUMEN must not open future-dated letters early');
  assert.match(read('little-universe/app.mjs'), /memory\.starter !== true/, 'Little Universe must not expose starter prompts as private records');
});
