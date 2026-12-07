// Regenerates the navigation regions of index.html from src/registry.js.
// `node scripts/sync-nav.mjs --check` exits 1 if index.html is out of date.
import { readFileSync, writeFileSync } from 'node:fs';
import { applyNav } from '../src/nav.js';

const file = new URL('../index.html', import.meta.url);
const current = readFileSync(file, 'utf8');
const next = applyNav(current);
if (process.argv.includes('--check')) {
  if (next !== current) { console.error('index.html navigation is out of date. Run: npm run sync-nav'); process.exit(1); }
  console.log('index.html navigation is in sync.');
} else {
  writeFileSync(file, next);
  console.log(next === current ? 'index.html already in sync.' : 'index.html navigation updated.');
}
