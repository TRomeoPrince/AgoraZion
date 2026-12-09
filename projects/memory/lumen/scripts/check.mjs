import { existsSync, readFileSync } from 'node:fs';
const required = ['index.html','style.css','app.js','src/core.mjs','manifest.webmanifest','service-worker.js','icons/lumen.svg','README.md','LICENSE','scripts/serve.mjs'];
for (const file of required) {
  if (!existsSync(file)) throw new Error(`Missing required file: ${file}`);
}
const html = readFileSync('index.html','utf8');
for (const ref of ['./style.css','./app.js','./manifest.webmanifest']) {
  if (!html.includes(ref)) throw new Error(`Missing reference ${ref}`);
}
JSON.parse(readFileSync('manifest.webmanifest','utf8'));
console.log('✓ Static project checks passed.');
