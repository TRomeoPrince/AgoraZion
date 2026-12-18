import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { Store, normalizeState } from './store.js';
import { GitHubClient, GitHubError } from './github.js';
import { buildHandover } from './handover.js';
import { EndpointStore, summarizeNetworkEvents } from './endpoint.js';
import { normalizeFibratusEvent } from './fibratus.js';
import { evaluateSystemAudit } from './detection.js';
import { IntelStore } from './intel.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = join(root, 'public');
const validUsername = /^[a-zA-Z0-9-]{1,39}$/;
const validRepoPart = /^[A-Za-z0-9_.-]{1,100}$/;
const allowedStatic = new Set(['/', '/index.html', '/styles.css', '/app.js', '/favicon.svg', '/manifest.webmanifest']);
const contentTypes = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };

function makeConfig(overrides = {}) {
  return {
    username: overrides.username || process.env.GITHUB_USERNAME || 'TRomeoPrince',
    token: overrides.token ?? process.env.GITHUB_TOKEN ?? '',
    host: overrides.host || process.env.HOST || '127.0.0.1',
    port: Number(overrides.port ?? process.env.PORT ?? 4173),
    accessKey: overrides.accessKey ?? process.env.SENTINEL_ACCESS_KEY ?? '',
    dataFile: overrides.dataFile || process.env.SENTINEL_DATA_FILE || join(homedir(), '.sentinel', 'data.json'),
    endpointFile: overrides.endpointFile || process.env.SENTINEL_ENDPOINT_FILE || join(homedir(), '.sentinel', 'endpoint-events.jsonl'),
    intelFile: overrides.intelFile || process.env.SENTINEL_INTEL_FILE || join(homedir(), '.sentinel', 'intel.json'),
    sensorToken: overrides.sensorToken ?? process.env.SENTINEL_SENSOR_TOKEN ?? '',
  };
}

function json(res, status, data, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(data));
}
function errorResponse(res, status, message) { json(res, status, { error: message }); }
function cookie(req, key) { return (req.headers.cookie || '').split(';').map(c => c.trim()).find(c => c.startsWith(`${key}=`))?.slice(key.length + 1); }
function isSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try { const u = new URL(origin); return u.host === req.headers.host && (u.protocol === 'http:' || u.protocol === 'https:'); } catch { return false; }
}
async function readJson(req, max = 1024 * 1024) {
  if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) throw Object.assign(new Error('Expected application/json body.'), { status: 415 });
  const chunks = []; let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > max) throw Object.assign(new Error('Request body too large.'), { status: 413 });
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw Object.assign(new Error('Invalid JSON.'), { status: 400 }); }
}
function requireString(value, name, max = 4000) {
  if (typeof value !== 'string' || value.trim().length === 0) throw Object.assign(new Error(`${name} is required.`), { status: 400 });
  return value.trim().slice(0, max);
}
const isDate = val => typeof val === 'string' && Number.isFinite(Date.parse(val));

export async function createApp(overrides = {}) {
  const config = makeConfig(overrides);
  if (!validUsername.test(config.username)) throw new Error('GITHUB_USERNAME is invalid.');
  if (!Number.isInteger(config.port) || config.port < 0 || config.port > 65535) throw new Error('Invalid PORT.');
  if (!['127.0.0.1', 'localhost', '::1'].includes(config.host) && config.accessKey.length < 20)
    throw new Error('Public/network binding requires SENTINEL_ACCESS_KEY of at least 20 characters.');
  const store = new Store(config.dataFile, config.username);
  await store.load();
  const client = overrides.github || new GitHubClient(config.token);
  const endpointStore = new EndpointStore(config.endpointFile);
  const intelStore = new IntelStore(config.intelFile);
  const enrichEndpointEvents = events => intelStore.enrichEvents(events);
  const sessions = new Set();
  const loginAttempts = new Map();
  let syncPromise = null;

  const sync = () => {
    if (syncPromise) return syncPromise;
    syncPromise = (async () => {
      const username = store.state.settings.username;
      const repositories = await client.repositories(username);
      const events = await client.events(username).catch(() => []);
      const syncedAt = new Date().toISOString();
      if (username === store.state.settings.username) await store.update(state => { state.cache = { repositories, events, syncedAt }; });
      return { repositories, events, syncedAt };
    })().finally(() => { syncPromise = null; });
    return syncPromise;
  };

  const handler = async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    try {
      if (config.host === '127.0.0.1' && !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(req.headers.host || '')) return errorResponse(res, 403, 'Invalid host.');
      const path = new URL(req.url || '/', 'http://localhost').pathname;
      const method = req.method || 'GET';
      if (!['GET', 'HEAD', 'POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) return errorResponse(res, 405, 'Method not allowed.');
      if (!['GET', 'HEAD'].includes(method) && !isSameOrigin(req)) return errorResponse(res, 403, 'Cross-origin requests are blocked.');

      if (path === '/api/health' && method === 'GET') return json(res, 200, { status: 'ok', app: 'sentinel' });
      if (path === '/api/endpoint/ingest' && method === 'POST') {
        const remote = String(req.socket.remoteAddress || '');
        const localOnly = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
        const supplied = Buffer.from(String(req.headers['x-sentinel-sensor-token'] || ''));
        const expected = Buffer.from(config.sensorToken);
        if (!localOnly || expected.length < 32 || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return errorResponse(res, 401, 'Local sensor authentication failed.');
        const body = await readJson(req, 256 * 1024);
        const events = await endpointStore.appendBatch(body.events);
        return json(res, 202, { accepted: events.length, lastEventId: events.at(-1).id });
      }
      if (path === '/api/endpoint/fibratus' && method === 'POST') {
        const remote = String(req.socket.remoteAddress || '');
        const localOnly = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
        const supplied = Buffer.from(String(req.headers['x-sentinel-sensor-token'] || ''));
        const expected = Buffer.from(config.sensorToken);
        if (!localOnly || expected.length < 32 || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return errorResponse(res, 401, 'Local sensor authentication failed.');
        const body = await readJson(req, 256 * 1024);
        const rawEvents = Array.isArray(body) ? body : Array.isArray(body.events) ? body.events : [body];
        if (rawEvents.length > 100) return errorResponse(res, 400, 'Send no more than 100 Fibratus events per request.');
        const normalized = rawEvents.map(normalizeFibratusEvent).filter(Boolean);
        if (!normalized.length) return errorResponse(res, 422, 'No supported Fibratus telemetry events were found.');
        const events = await endpointStore.appendBatch(normalized);
        return json(res, 202, { accepted: events.length, ignored: rawEvents.length - events.length, lastEventId: events.at(-1).id });
      }
      if (path === '/api/endpoint/audit' && method === 'POST') {
        const remote = String(req.socket.remoteAddress || '');
        const localOnly = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
        const supplied = Buffer.from(String(req.headers['x-sentinel-sensor-token'] || ''));
        const expected = Buffer.from(config.sensorToken);
        if (!localOnly || expected.length < 32 || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return errorResponse(res, 401, 'Local sensor authentication failed.');
        const body = await readJson(req, 512 * 1024);
        const events = await endpointStore.appendBatch(evaluateSystemAudit(body.snapshot || body));
        return json(res, 202, { accepted: events.length, lastEventId: events.at(-1).id });
      }
      if (path === '/api/intel/import' && method === 'POST') {
        const remote = String(req.socket.remoteAddress || '');
        const localOnly = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
        const supplied = Buffer.from(String(req.headers['x-sentinel-sensor-token'] || ''));
        const expected = Buffer.from(config.sensorToken);
        if (!localOnly || expected.length < 32 || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return errorResponse(res, 401, 'Local sensor authentication failed.');
        const body = await readJson(req, 2 * 1024 * 1024);
        const result = await intelStore.importBatch(body.indicators);
        return json(res, 202, result);
      }
      const authed = !config.accessKey || sessions.has(cookie(req, 'sentinel_session'));
      if (path === '/api/auth/state' && method === 'GET') return json(res, 200, { required: !!config.accessKey, authenticated: authed });
      if (path === '/api/auth/login' && method === 'POST') {
        if (!config.accessKey) return json(res, 200, { authenticated: true });
        const ip = req.socket.remoteAddress || 'unknown';
        const entry = loginAttempts.get(ip) || { count: 0, at: Date.now() };
        if (Date.now() - entry.at > 10 * 60 * 1000) { entry.count = 0; entry.at = Date.now(); }
        if (entry.count >= 8) return errorResponse(res, 429, 'Too many attempts. Retry in ten minutes.');
        const body = await readJson(req);
        const candidate = typeof body.key === 'string' ? body.key : '';
        const a = Buffer.from(candidate), b = Buffer.from(config.accessKey);
        if (a.length !== b.length || !timingSafeEqual(a, b)) {
          entry.count++; loginAttempts.set(ip, entry);
          return errorResponse(res, 401, 'Incorrect access key.');
        }
        loginAttempts.delete(ip);
        const session = randomBytes(32).toString('hex'); sessions.add(session);
        const secure = req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https';
        return json(res, 200, { authenticated: true }, { 'Set-Cookie': `sentinel_session=${session}; HttpOnly; SameSite=Strict; Path=/; ${secure ? 'Secure; ' : ''}Max-Age=604800` });
      }
      if (path === '/api/auth/logout' && method === 'POST') {
        sessions.delete(cookie(req, 'sentinel_session'));
        return json(res, 200, { authenticated: false }, { 'Set-Cookie': 'sentinel_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
      }
      if (path.startsWith('/api/') && !authed) return errorResponse(res, 401, 'Unlock SENTINEL first.');
      if (path === '/api/bootstrap' && method === 'GET') {
        return json(res, 200, {
          settings: store.state.settings,
          ideas: store.state.ideas,
          notes: store.state.notes,
          starred: store.state.starred,
          ...store.state.cache,
          integration: { mode: config.token ? 'authenticated' : 'public', username: store.state.settings.username },
          endpoint: { status: await endpointStore.status(), coverage: await endpointStore.coverage(1000), events: await enrichEndpointEvents(await endpointStore.list(100)), network: summarizeNetworkEvents(await enrichEndpointEvents(await endpointStore.list(1000))), intel: await intelStore.status() },
        });
      }
      if (path === '/api/endpoint/status' && method === 'GET') return json(res, 200, await endpointStore.status());\n      if (path === '/api/endpoint/coverage' && method === 'GET') return json(res, 200, await endpointStore.coverage(1000));
      if (path === '/api/endpoint/events' && method === 'GET') return json(res, 200, { events: await enrichEndpointEvents(await endpointStore.list(Number(new URL(req.url || '/', 'http://localhost').searchParams.get('limit') || 200))) });
      if (path === '/api/endpoint/network' && method === 'GET') return json(res, 200, { connections: summarizeNetworkEvents(await enrichEndpointEvents(await endpointStore.list(1000))) });
      if (path === '/api/intel/status' && method === 'GET') return json(res, 200, await intelStore.status());
      if (path === '/api/sync' && method === 'POST') return json(res, 200, await sync());
      if (path === '/api/settings' && method === 'PATCH') {
        const body = await readJson(req);
        const username = requireString(body.username, 'GitHub username', 39);
        if (!validUsername.test(username)) return errorResponse(res, 400, 'Enter a valid GitHub username.');
        await store.update(state => {
          if (state.settings.username !== username) {
            state.settings.username = username;
            state.cache = { repositories: [], events: [], syncedAt: null };
          }
        });
        return json(res, 200, { settings: store.state.settings });
      }
      if (path === '/api/ideas' && method === 'POST') {
        const body = await readJson(req);
        const title = requireString(body.title, 'Idea title', 120);
        const now = new Date().toISOString();
        const idea = {
          id: randomBytes(16).toString('hex'), title,
          body: typeof body.body === 'string' ? body.body.trim().slice(0, 4000) : '',
          status: ['spark', 'exploring', 'building'].includes(body.status) ? body.status : 'spark',
          priority: ['low', 'medium', 'high'].includes(body.priority) ? body.priority : 'medium',
          createdAt: now, updatedAt: now,
        };
        await store.update(state => { state.ideas.unshift(idea); });
        return json(res, 201, { idea });
      }
      const ideaRoute = path.match(/^\/api\/ideas\/([a-f0-9]{32}|[a-f0-9-]{36})$/i);
      if (ideaRoute && ['PATCH', 'DELETE'].includes(method)) {
        const id = ideaRoute[1];
        if (!store.state.ideas.some(i => i.id === id)) return errorResponse(res, 404, 'Idea not found.');
        if (method === 'DELETE') {
          await store.update(state => { state.ideas = state.ideas.filter(i => i.id !== id); });
          return json(res, 200, { deleted: true });
        }
        const body = await readJson(req);
        await store.update(state => {
          const idea = state.ideas.find(i => i.id === id);
          if (typeof body.title === 'string' && body.title.trim()) idea.title = body.title.trim().slice(0, 120);
          if (typeof body.body === 'string') idea.body = body.body.trim().slice(0, 4000);
          if (['spark', 'exploring', 'building'].includes(body.status)) idea.status = body.status;
          if (['low', 'medium', 'high'].includes(body.priority)) idea.priority = body.priority;
          idea.updatedAt = new Date().toISOString();
        });
        return json(res, 200, { idea: store.state.ideas.find(i => i.id === id) });
      }
      const repoRoute = path.match(/^\/api\/(detail|handover|notes)\/([^/]+)\/([^/]+)$/);
      if (repoRoute) {
        const [, action, owner, repo] = repoRoute;
        if (!validRepoPart.test(owner) || !validRepoPart.test(repo)) return errorResponse(res, 400, 'Invalid repository name.');
        const key = `${owner}/${repo}`;
        if (action === 'notes' && method === 'PUT') {
          const body = await readJson(req);
          if (typeof body.note !== 'string') return errorResponse(res, 400, 'Note must be text.');
          await store.update(state => { state.notes[key] = body.note.slice(0, 15000); });
          return json(res, 200, { note: store.state.notes[key] });
        }
        if (action === 'detail' && method === 'GET') return json(res, 200, await client.detail(owner, repo));
        if (action === 'handover' && method === 'GET') {
          const report = buildHandover(await client.detail(owner, repo), store.state.notes[key] || '');
          res.writeHead(200, { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Disposition': `attachment; filename="${repo.replace(/[^\w.-]/g, '-')}-handover.md"` });
          return res.end(report);
        }
      }
      if (path === '/api/star' && method === 'POST') {
        const body = await readJson(req);
        if (typeof body.repo !== 'string' || !/^[\w.-]+\/[\w.-]+$/.test(body.repo)) return errorResponse(res, 400, 'Invalid repository.');
        await store.update(state => {
          if (state.starred.includes(body.repo)) state.starred = state.starred.filter(x => x !== body.repo);
          else state.starred.push(body.repo);
        });
        return json(res, 200, { starred: store.state.starred });
      }
      if (path === '/api/export' && method === 'GET') {
        const backup = JSON.stringify(store.export(), null, 2) + '\n';
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Disposition': 'attachment; filename="sentinel-workspace-backup.json"' });
        return res.end(backup);
      }
      if (path === '/api/import' && method === 'POST') {
        const body = await readJson(req, 2 * 1024 * 1024);
        if (body?.version !== 1) return errorResponse(res, 400, 'Unsupported workspace backup version.');
        const imported = normalizeState(body, config.username);
        await store.update(state => {
          state.settings = imported.settings; state.ideas = imported.ideas;
          state.notes = imported.notes; state.starred = imported.starred;
          state.cache = { repositories: [], events: [], syncedAt: null };
        });
        return json(res, 200, { imported: true });
      }
      if (path.startsWith('/api/')) return errorResponse(res, 404, 'Unknown API endpoint.');
      if (!allowedStatic.has(path) || !['GET', 'HEAD'].includes(method)) return errorResponse(res, 404, 'Page not found.');
      const filename = path === '/' ? '/index.html' : path;
      const content = await readFile(join(publicDir, filename));
      res.writeHead(200, { 'Content-Type': contentTypes[extname(filename)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      return res.end(method === 'HEAD' ? undefined : content);
    } catch (error) {
      const status = error.status || (error instanceof GitHubError ? error.status : 500);
      if (status >= 500) console.error('[sentinel]', error.message);
      if (!res.headersSent) errorResponse(res, status, status === 500 ? 'Unexpected server error.' : error.message);
      else res.end();
    }
  };
  const server = http.createServer(handler);
  return { server, store, sync, config };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (typeof process.loadEnvFile === 'function') {
    try { process.loadEnvFile(resolve(root, '.env')); } catch (error) { if (error.code !== 'ENOENT') console.error('[sentinel] project .env:', error.message); }
    try { process.loadEnvFile(join(homedir(), '.sentinel', '.env')); } catch (error) { if (error.code !== 'ENOENT') console.error('[sentinel] user .env:', error.message); }
  }
  createApp().then(({ server, config }) => {
    server.listen(config.port, config.host, () => {
      console.log(`\n  PROJECT SENTINEL  /  v1.0\n  → http://${config.host}:${server.address().port}\n  → ${config.token ? 'Token-authenticated GitHub' : 'Public GitHub mode'}\n  → Local-first workspace ready\n`);
    });
  }).catch(error => { console.error('[sentinel] Startup failed:', error.message); process.exitCode = 1; });
}
