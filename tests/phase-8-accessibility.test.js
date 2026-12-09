import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const shellCss = read('styles.css');

function themeBlock(selector) {
  const start = shellCss.indexOf(selector);
  assert.notEqual(start, -1, 'missing theme definition: ' + selector);
  const open = shellCss.indexOf('{', start);
  const close = shellCss.indexOf('}', open);
  return shellCss.slice(open + 1, close);
}
function themeToken(block, name) {
  const match = block.match(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ':\\s*([^;\\s]+)'));
  assert.ok(match, 'missing theme token ' + name);
  return match[1].trim();
}
function luminance(hex) {
  let value = hex.replace('#', '');
  if (value.length === 3) value = value.split('').map(char => char + char).join('');
  assert.match(value, /^[0-9a-f]{6}$/i, 'expected a solid hex color');
  const rgb = [0, 2, 4].map(index => parseInt(value.slice(index, index + 2), 16) / 255)
    .map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
function ratio(foreground, background) {
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

const themes = [
  [':root{', 'Agora Light'],
  [':root[data-theme=dark]', 'Agora Night'],
  [':root[data-theme=cosmic]', 'Agora Cosmic'],
  [':root[data-theme=continuum-light]', 'CONTINUUM Light'],
  [':root[data-theme=continuum-dark]', 'CONTINUUM Dark'],
  [':root[data-theme=little-universe-light]', 'Little Universe Daylight'],
  [':root[data-theme=little-universe-dark]', 'Little Universe Midnight']
];

test('all seven shell themes provide WCAG AA contrast for core text and accent tokens', () => {
  for (const [selector, label] of themes) {
    const block = themeBlock(selector);
    const canvas = themeToken(block, '--canvas');
    const surface = themeToken(block, '--surface');
    for (const [foreground, background] of [
      ['--ink', canvas], ['--muted', canvas], ['--soft-ink', surface], ['--accent', canvas]
    ]) {
      const value = ratio(themeToken(block, foreground), background);
      assert.ok(value >= 4.5, label + ' ' + foreground + ' contrast is ' + value.toFixed(2) + ':1');
    }
  }
});

test('root application exposes a skip link, named primary navigation and a main landmark', () => {
  const html = read('index.html');
  assert.match(html, /class="skip-link"[^>]*href="#main"/);
  assert.match(html, /<aside[^>]*aria-label="Primary navigation"/);
  assert.match(html, /<main\b/);
});

test('PRINCE OS editor and command dialogs have names and keyboard focus containment', () => {
  const layout = read('prince-os/src/layout.js');
  const app = read('prince-os/src/app.js');
  assert.match(layout, /role='dialog' aria-modal='true' aria-labelledby='modal-title'/);
  assert.match(layout, /<h2 id='modal-title'>/);
  assert.match(layout, /aria-label='Open settings'/);
  assert.match(layout, /aria-label='Command palette'/);
  assert.match(app, /event\.key === 'Tab' && \(ui\.modal \|\| ui\.commandOpen\)/);
  assert.match(app, /event\.shiftKey[\s\S]*last\.focus\(\)/);
  assert.match(app, /dialogReturnFocus/);
  assert.match(app, /restoreDialogFocus\(\)/);
  assert.match(app, /function openCommandPalette\(\)/);
  assert.match(app, /function closeCommandPalette\(\)/);
  assert.match(app, /restoreCommandFocus\(\)/);
  assert.match(app, /root\.querySelector\('#main-content'\)\?\.focus\(\)/);
});

test('native workspace dialogs reference visible headings', () => {
  const lumen = read('lumen/index.html');
  const universe = read('little-universe/index.html');
  const sentinel = read('projects/sentinel/public/app.js');
  assert.match(lumen, /<dialog[^>]*aria-labelledby="editorHeading"/);
  assert.match(lumen, /<h2 id="editorHeading"/);
  assert.match(universe, /<dialog[^>]*aria-labelledby="momentDialogTitle"/);
  assert.match(universe, /<dialog[^>]*aria-labelledby="letterTitle"/);
  assert.match(universe, /<dialog[^>]*aria-labelledby="settingsTitle"/);
  assert.match(sentinel, /setAttribute\('aria-labelledby','modal-title'\)/);
  assert.match(sentinel, /heading\.id='modal-title'/);
});

test('all audited workspaces retain visible focus, reduced motion and narrow layouts', () => {
  const workspaces = [
    ['Agora Zion', 'styles.css'],
    ['CONTINUUM', 'continuum/src/styles.css'],
    ['PRINCE OS', 'prince-os/styles.css'],
    ['LUMEN', 'lumen/style.css'],
    ['Little Universe', 'little-universe/style.css'],
    ['SENTINEL', 'projects/sentinel/public/styles.css']
  ];
  for (const [name, file] of workspaces) {
    const css = read(file);
    assert.match(css, /:focus-visible/, name + ' must show keyboard focus');
    assert.match(css, /prefers-reduced-motion\s*:\s*reduce/, name + ' must respect reduced motion');
    assert.match(css, /@media[^\{]*max-width/i, name + ' must provide a narrow-screen layout');
  }
});

test('PRINCE OS generated form controls remain programmatically labelled', () => {
  const layout = read('prince-os/src/layout.js');
  assert.match(layout, /return "<label class='field'><span>"[\s\S]*<input name='/);
  assert.match(layout, /return "<label class='field'><span>"[\s\S]*<textarea name='/);
  assert.match(layout, /return "<label class='field'><span>"[\s\S]*<select name='/);
});

test('LUMEN editor validation is field-associated and announced to assistive technology', () => {
  const html = read('lumen/index.html');
  const app = read('lumen/app.js');
  assert.match(html, /id="editorError" role="alert" aria-live="assertive" hidden/);
  for (const id of ['entryTitle', 'entryBody', 'entryDate', 'entryOpenDate']) {
    assert.match(html, new RegExp('id="' + id + '"[^>]*aria-describedby="editorError"'));
  }
  assert.match(app, /function showEditorError\(field, message\)/);
  assert.match(app, /field\?\.setAttribute\('aria-invalid', 'true'\)/);
  assert.match(app, /Choose the day you want to remember/);
  assert.match(app, /Choose a date to open this letter/);
  assert.match(app, /function clearEditorError\(\)/);
});
