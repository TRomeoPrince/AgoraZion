import { mkdir, readFile, rename, writeFile, rm } from 'node:fs/promises';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';

export const defaultState = (username = 'TRomeoPrince') => ({
  version: 1,
  settings: { username },
  ideas: [],
  notes: {},
  starred: [],
  cache: { repositories: [], events: [], syncedAt: null },
});

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const cleanText = (value, max = 5000) => String(value ?? '').trim().slice(0, max);
const validRepo = value => /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value);

export function normalizeState(raw, defaultUsername = 'TRomeoPrince') {
  if (!isObject(raw)) throw new Error('Invalid workspace backup: expected an object');
  const state = defaultState(defaultUsername);
  const username = cleanText(raw.settings?.username || defaultUsername, 39);
  state.settings.username = /^[a-zA-Z0-9-]{1,39}$/.test(username) ? username : defaultUsername;
  state.ideas = Array.isArray(raw.ideas) ? raw.ideas.slice(0, 1000).filter(isObject).map(item => ({
    id: /^(?:[0-9a-f]{32}|[0-9a-f-]{36})$/i.test(item.id || '') ? item.id : randomUUID(),
    title: cleanText(item.title, 120),
    body: cleanText(item.body, 4000),
    status: ['spark', 'exploring', 'building'].includes(item.status) ? item.status : 'spark',
    priority: ['low', 'medium', 'high'].includes(item.priority) ? item.priority : 'medium',
    createdAt: isFiniteDate(item.createdAt) ? item.createdAt : new Date().toISOString(),
    updatedAt: isFiniteDate(item.updatedAt) ? item.updatedAt : new Date().toISOString(),
  })).filter(i => i.title) : [];
  if (isObject(raw.notes)) for (const [repo, note] of Object.entries(raw.notes).slice(0, 500)) {
    if (validRepo(repo) && typeof note === 'string') state.notes[repo] = cleanText(note, 15000);
  }
  state.starred = Array.isArray(raw.starred) ? [...new Set(raw.starred.filter(item => typeof item === 'string' && validRepo(item)))].slice(0, 500) : [];
  // Cached GitHub data is never trusted when importing a backup.
  return state;
}

function isFiniteDate(s) { return typeof s === 'string' && Number.isFinite(Date.parse(s)); }

export class Store {
  constructor(file, username) {
    this.file = file;
    this.state = defaultState(username);
    this.queue = Promise.resolve();
  }
  async load() {
    try {
      const parsed = JSON.parse(await readFile(this.file, 'utf8'));
      const restored = normalizeState(parsed, this.state.settings.username);
      if (isObject(parsed.cache)) {
        restored.cache.repositories = Array.isArray(parsed.cache.repositories) ? parsed.cache.repositories.filter(isObject).slice(0, 300) : [];
        restored.cache.events = Array.isArray(parsed.cache.events) ? parsed.cache.events.filter(isObject).slice(0, 100) : [];
        restored.cache.syncedAt = typeof parsed.cache.syncedAt === 'string' ? parsed.cache.syncedAt : null;
      }
      this.state = restored;
    } catch (error) {
      if (error.code !== 'ENOENT') throw new Error(`Cannot load workspace (${this.file}): ${error.message}`);
    }
    return this.state;
  }
  // Serialize writes and rename atomically so concurrent requests cannot corrupt a workspace.
  async update(mutator) {
    const execute = async () => {
      const next = structuredClone(this.state);
      const value = await mutator(next);
      await mkdir(dirname(this.file), { recursive: true, mode: 0o700 });
      const temp = `${this.file}.${process.pid}.${randomUUID()}.tmp`;
      try {
        await writeFile(temp, JSON.stringify(next, null, 2) + '\n', { mode: 0o600 });
        await rename(temp, this.file);
      } catch (error) {
        await rm(temp, { force: true }).catch(() => {});
        throw error;
      }
      this.state = next;
      return value;
    };
    const result = this.queue.then(execute);
    this.queue = result.catch(() => {});
    return result;
  }
  export() {
    const { settings, ideas, notes, starred } = this.state;
    return { version: 1, exportedAt: new Date().toISOString(), settings, ideas, notes, starred };
  }
}
