import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
function tokenBlock(selector) {
  const start = css.indexOf(selector);
  assert.notEqual(start, -1, 'missing theme selector: ' + selector);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}
function token(block, name) {
  const match = block.match(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ':([^;]+)'));
  assert.ok(match, 'missing token ' + name);
  return match[1].trim();
}
function luminance(hex) {
  let value = hex.replace('#', '');
  if (value.length === 3) value = value.split('').map(char => char + char).join('');
  assert.match(value, /^[0-9a-f]{6}$/i, 'expected six-digit hex color');
  const channels = [0, 2, 4].map(index => parseInt(value.slice(index, index + 2), 16) / 255)
    .map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}
function contrast(foreground, background) {
  const [light, dark] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}
const themes = [
  [':root{', 'Agora Light'],
  [':root[data-theme=continuum-light]', 'CONTINUUM Light'],
  [':root[data-theme=little-universe-light]', 'Little Universe Light']
];

test('light-theme text and accent tokens meet WCAG AA normal-text contrast', () => {
  for (const [selector, label] of themes) {
    const block = tokenBlock(selector);
    const canvas = token(block, '--canvas');
    const surface = token(block, '--surface');
    const pairs = [
      ['--ink', '--canvas'],
      ['--muted', '--canvas'],
      ['--soft-ink', '--surface'],
      ['--accent', '--canvas']
    ];
    for (const [foreground, background] of pairs) {
      const ratio = contrast(token(block, foreground), background === '--canvas' ? canvas : surface);
      assert.ok(ratio >= 4.5, label + ' ' + foreground + ' contrast is ' + ratio.toFixed(2) + ':1');
    }
    assert.ok(contrast('#ffffff', token(block, '--dark')) >= 4.5, label + ' primary button text contrast');
  }
});
