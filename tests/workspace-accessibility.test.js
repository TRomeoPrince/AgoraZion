import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

const workspaces = [
  { name: 'CONTINUUM', html: 'continuum/index.html', css: 'continuum/src/styles.css', main: 'continuum/index.html' },
  { name: 'PRINCE OS', html: 'prince-os/index.html', css: 'prince-os/styles.css', main: 'prince-os/src/layout.js' },
  { name: 'LUMEN', html: 'lumen/index.html', css: 'lumen/style.css', main: 'lumen/index.html' },
  { name: 'Little Universe', html: 'little-universe/index.html', css: 'little-universe/style.css', main: 'little-universe/index.html' }
];

test('embedded workspaces declare language, viewport and page titles', () => {
  for (const workspace of workspaces) {
    const html = read(workspace.html);
    assert.match(html, /<html[^>]*\blang=["']en["']/i, workspace.name + ' must declare document language');
    assert.match(html, /<meta[^>]*name=["']viewport["']/i, workspace.name + ' must declare a viewport');
    assert.match(html, /<title>[^<]+<\/title>/i, workspace.name + ' must have a page title');
    assert.match(html, /name=["']description["']/i, workspace.name + ' should provide a page description');
  }
});

test('embedded workspace views expose a main landmark', () => {
  for (const workspace of workspaces) {
    const source = read(workspace.main);
    assert.match(source, /<main\b|createElement\(['"]main['"]\)|<main[\s>]/i, workspace.name + ' must expose a main landmark');
  }
});

test('embedded workspace styles preserve keyboard focus and reduced-motion support', () => {
  for (const workspace of workspaces) {
    const css = read(workspace.css);
    assert.match(css, /:focus-visible/, workspace.name + ' must provide visible keyboard focus');
    assert.match(css, /prefers-reduced-motion\s*:\s*reduce/, workspace.name + ' must respect reduced-motion preference');
    assert.match(css, /@media[^\{]*max-width/i, workspace.name + ' must include a narrow-screen layout');
  }
});


test('shared workspace shell and frame sizing are present in the root experience', () => {
  const app = read('src/app.js');
  const css = read('styles.css');
  for (const route of ['engineering', 'prince-os', 'little-universe', 'lumen']) {
    assert.ok(app.includes(`route: '${route}'`), route + ' must use the shared workspace shell');
  }
  assert.match(css, /\.embedded-workspace-header/);
  assert.match(css, /\.embedded-workspace-status/);
  assert.match(css, /\.embedded-workspace-frame/);
  assert.match(css, /@media \(max-width: 650px\)/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});


test('CONTINUUM provides a visible keyboard skip link to its main content', () => {
  const html = read('continuum/index.html');
  const css = read('continuum/src/styles.css');
  assert.match(html, /class="skip-link" href="#main"/);
  assert.match(html, /<main class="content" id="main"/);
  assert.match(css, /\.skip-link:focus\s*\{/);
  assert.match(css, /outline:\s*3px solid var\(--accent\)/);
});
