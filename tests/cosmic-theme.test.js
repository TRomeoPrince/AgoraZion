import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { THEMES, THEME_COLORS } from '../src/themes.js';

const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

function tokens(theme) {
  const start = css.indexOf(`:root[data-theme=${theme}]{`);
  assert.ok(start >= 0, `no :root block for ${theme}`);
  const body = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries([...body.matchAll(/--([a-z-]+):([^;}]+)/g)].map(m => [m[1], m[2].trim()]));
}
const channel = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const luminance = hex => { const n = parseInt(hex.slice(1), 16); return 0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255); };
const ratio = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('Agora Cosmic is registered with the specified palette', () => {
  assert.ok(THEMES.includes('cosmic'));
  const t = tokens('cosmic');
  assert.equal(t.canvas, '#0b1120');
  assert.equal(t.ink, '#f8fafc');
  assert.equal(t.muted, '#94a3b8');
  assert.equal(t.accent, '#d4af37');
  assert.equal(THEME_COLORS.cosmic, t.canvas);
});

test('Agora Cosmic text and accent pairs meet WCAG AA (4.5:1)', () => {
  const t = tokens('cosmic');
  const pairs = [['ink', 'canvas'], ['ink', 'surface'], ['soft-ink', 'surface'], ['muted', 'canvas'], ['muted', 'surface'],
    ['muted', 'nav'], ['accent', 'canvas'], ['accent', 'surface'], ['accent', 'nav-active'], ['ink', 'nav-active']];
  for (const [fg, bg] of pairs) assert.ok(ratio(t[fg], t[bg]) >= 4.5, `${fg} on ${bg} = ${ratio(t[fg], t[bg]).toFixed(2)}`);
  assert.ok(ratio('#0b1120', t.accent) >= 4.5, 'button label on gold');
  assert.ok(ratio('#0b1120', t['accent-hover']) >= 4.5, 'button label on hover gold');
});

test('skip link follows the theme instead of a fixed white background', () => {
  const rule = css.match(/\.skip-link\{[^}]*\}/)[0];
  assert.ok(!/background:#fff/.test(rule));
  assert.match(rule, /background:var\(--surface\)/);
});

test('Cosmic limits blur to chrome and honours reduced transparency', () => {
  const blurred = [...css.matchAll(/\[data-theme=cosmic\][^{]*\{[^}]*backdrop-filter:blur/g)].map(m => m[0]);
  assert.equal(blurred.length, 1);
  assert.match(css, /prefers-reduced-transparency:reduce\)\{\[data-theme=cosmic\]/);
});
