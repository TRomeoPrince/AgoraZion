import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const base = process.env.BASE_SHA;
if (!base || !/^[0-9a-f]{7,40}$/i.test(base)) {
  console.error('BASE_SHA must be a commit SHA supplied by the workflow.');
  process.exit(1);
}
const changed = execFileSync('git', ['diff', '--name-only', `${base}...HEAD`], { encoding: 'utf8' })
  .split('\n').filter(Boolean);
const coreAsset = path => path === 'index.html' || path === 'styles.css' ||
  /^src\/.*\.(?:js|css)$/.test(path);
if (!changed.some(coreAsset)) {
  console.log('No core JS/CSS assets changed; service-worker cache bump not required.');
  process.exit(0);
}
const previous = execFileSync('git', ['show', `${base}:sw.js`], { encoding: 'utf8' });
const current = readFileSync('sw.js', 'utf8');
const cacheName = source => source.match(/^const CACHE = ['"]([^'"]+)['"];/m)?.[1] || '';
const before = cacheName(previous);
const after = cacheName(current);
const version = name => name.match(/^(.*?)(\d+)$/);
const oldVersion = version(before);
const newVersion = version(after);
if (!before || !after || before === after || !oldVersion || !newVersion ||
    oldVersion[1] !== newVersion[1] || Number(newVersion[2]) <= Number(oldVersion[2])) {
  console.error(`Core assets changed, so sw.js must increment its cache name (found "${before}" -> "${after}").`);
  process.exit(1);
}
console.log(`Service-worker cache version advanced: ${before} -> ${after}`);
