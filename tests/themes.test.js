import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { THEMES, THEME_COLORS, DEFAULT_THEME, isTheme } from '../src/themes.js';

const root = fileURLToPath(new URL('..', import.meta.url));

function sourceFiles(dir = root, out = []) {
  for (const name of fs.readdirSync(dir)) {
    if (['node_modules', '.git', 'tests'].includes(name)) continue;
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) sourceFiles(full, out);
    else if (/\.(js|mjs)$/.test(name)) out.push(full);
  }
  return out;
}

test('theme registry is consistent', () => {
  assert.equal(new Set(THEMES).size, THEMES.length);
  assert.ok(isTheme(DEFAULT_THEME));
  assert.deepEqual(Object.keys(THEME_COLORS).sort(), [...THEMES].sort());
  for (const color of Object.values(THEME_COLORS)) assert.match(color, /^#[0-9a-f]{6}$/i);
  assert.equal(isTheme('nope'), false);
  assert.equal(isTheme(undefined), false);
  assert.equal(isTheme('__proto__'), false);
});

test('no module keeps its own copy of the theme list', () => {
  const duplicate = /\[\s*['"]light['"]\s*,\s*['"]dark['"]\s*,/;
  const offenders = sourceFiles()
    .filter(file => !file.endsWith(path.join('src', 'themes.js')))
    .filter(file => duplicate.test(fs.readFileSync(file, 'utf8')))
    .map(file => path.relative(root, file));
  assert.deepEqual(offenders, [], 'import THEMES/isTheme from src/themes.js instead');
});

test('settings offers a choice for every registered theme', () => {
  const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  for (const theme of THEMES) {
    assert.ok(app.includes(`data-theme="${theme}"`), `settings is missing a button for ${theme}`);
  }
});

test('service worker precaches the theme registry', () => {
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.ok(sw.includes('./src/themes.js'));
});

test('sidebar text follows the theme ink so the wordmark stays legible on every route', () => {
  const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.sidebar\{color:var\(--ink\)\}/);
});
