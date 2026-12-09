import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync(new URL('../little-universe/app.mjs', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../little-universe/style.css', import.meta.url), 'utf8');

test('Little Universe consumes the complete Agora theme token contract', () => {
  assert.match(app, /import \{ isTheme \} from '\.\.\/src\/themes\.js'/);
  assert.match(app, /function applyAgoraAppearance\(theme, tokens = \{\}\)/);
  for (const token of ['--bg', '--text', '--muted', '--surface', '--surface2', '--line', '--gold', '--button', '--button-text', '--shadow', '--serif', '--sans']) {
    assert.ok(app.includes(`set('${token}'`), token + ' must be mapped from Agora tokens');
  }
  assert.match(app, /event\.detail\?\.tokens/);
  assert.match(app, /root\.style\.colorScheme/);
  assert.match(css, /html\[data-agora-theme\] \.primary-button/);
  assert.match(css, /html\[data-agora-theme\] \.modal input/);
});
test('Little Universe validates theme names and retains its day/night fallback for standalone use', () => {
  assert.match(app, /if \(!isTheme\(theme\)\) return/);
  assert.match(app, /root\.dataset\.theme = \/dark\$\/.test\(theme\).*\? 'night' : 'day'/);
  assert.match(css, /html\[data-theme="day"\]/);
  assert.match(css, /:root\{/);
});
