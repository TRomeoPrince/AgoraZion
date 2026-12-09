// PRINCE OS — domain logic. No third-party runtime dependencies.
export const STORAGE_KEY = 'prince-os:v1';
export const SCHEMA_VERSION = 1;
export const STAGES = ['Unsorted', 'Idea', 'Building', 'Live', 'Paused'];
export const TASK_STATES = ['todo', 'doing', 'done'];
export const CURRENCIES = ['UGX', 'USD'];

export function localDate(date = new Date()) {
  const d = new Date(date);
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}
export function newId() {
  return (globalThis.crypto && globalThis.crypto.randomUUID)
    ? globalThis.crypto.randomUUID()
    : 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}
export function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, function (c) {
    return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
  });
}
export function cleanText(value, limit = 300) {
  return String(value ?? '').trim().slice(0, limit);
}
export function safeUrl(value) {
  try {
    const url = new URL(String(value));
    return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
  } catch (_) { return ''; }
}
export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, Number(value) || 0));
}
export function formatMoney(value, currency = 'UGX') {
  const code = CURRENCIES.includes(currency) ? currency : 'UGX';
  return new Intl.NumberFormat('en-UG', {
    style: 'currency', currency: code,
    maximumFractionDigits: code === 'UGX' ? 0 : 2,
    minimumFractionDigits: code === 'UGX' ? 0 : 2
  }).format(Number(value) || 0);
}
export function shortDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return 'No date';
  const d = new Date(value + 'T12:00:00');
  return Number.isNaN(d.getTime()) ? 'No date' : d.toLocaleDateString('en-UG', { month: 'short', day: 'numeric', year: 'numeric' });
}
export function relativeDays(value, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return null;
  const target = new Date(value + 'T12:00:00');
  const current = new Date(localDate(now) + 'T12:00:00');
  if (Number.isNaN(target.getTime())) return null;
  return Math.round((target - current) / 86400000);
}
export function daysTo2030(now = new Date()) {
  return Math.max(0, relativeDays('2030-01-01', now) ?? 0);
}
export function sumTransactions(transactions, currency, period = null) {
  const matching = transactions.filter(function (tx) {
    return tx.currency === currency && (!period || tx.date.slice(0, 7) === period);
  });
  const income = matching.filter(function (t) { return t.kind === 'income'; }).reduce(function (a, t) { return a + t.amount; }, 0);
  const expenses = matching.filter(function (t) { return t.kind === 'expense'; }).reduce(function (a, t) { return a + t.amount; }, 0);
  return { income, expenses, net: income - expenses, count: matching.length };
}
export function monthSeries(transactions, currency, count = 6, now = new Date()) {
  const months = [];
  for (let n = count - 1; n >= 0; n--) {
    const date = new Date(now.getFullYear(), now.getMonth() - n, 1);
    const period = date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0');
    months.push({
      period, label: date.toLocaleDateString('en-UG', { month: 'short' }),
      ...sumTransactions(transactions, currency, period)
    });
  }
  return months;
}
export function getStats(data) {
  return {
    activeProjects: data.projects.filter(function (p) { return p.stage === 'Building' || p.stage === 'Live'; }).length,
    openTasks: data.tasks.filter(function (t) { return t.status !== 'done'; }).length,
    completedTasks: data.tasks.filter(function (t) { return t.status === 'done'; }).length,
    notes: data.notes.length,
    projects: data.projects.length
  };
}
const dateCreated = '2026-12-01';
export function starterData() {
  return {
    version: SCHEMA_VERSION,
    settings: { founder: 'Prince', github: 'TRomeoPrince', theme: 'dark', currency: 'UGX' },
    projects: [
      { id: 'taskharbor', name: 'TaskHarbor', category: 'Platform', stage: 'Building', progress: 65, description: 'A microtask marketplace connecting opportunity with action.', repo: 'https://github.com/TRomeoPrince/TaskHarbor', site: 'https://www.taskharbor.cc.cd/', accent: 'purple', source: 'starter', updatedAt: dateCreated },
      { id: 'bpvirtual', name: 'BP Virtual Predictor', category: 'Analytics', stage: 'Building', progress: 72, description: 'Pattern research, prediction analytics, and responsible performance tracking.', repo: 'https://github.com/TRomeoPrince/Virtual_AI-predictor', site: 'https://bpvirtual.cc.cd/', accent: 'cyan', source: 'starter', updatedAt: dateCreated },
      { id: 'goldai', name: 'GOLD_AI', category: 'Trading research', stage: 'Building', progress: 42, description: 'Research-driven algorithmic trading experiments and independent backtests.', repo: '', site: '', accent: 'gold', source: 'starter', updatedAt: dateCreated },
      { id: 'telegram', name: 'Telegram Automation', category: 'Automation', stage: 'Building', progress: 55, description: 'Bots for communities, subscriptions, invitations, and publishing workflows.', repo: 'https://github.com/TRomeoPrince/TG-Invite_tracker_bot', site: '', accent: 'pink', source: 'starter', updatedAt: dateCreated },
      { id: 'bibleai', name: 'Bible AI', category: 'Knowledge', stage: 'Idea', progress: 25, description: 'An intelligent, reference-aware Scripture study workspace.', repo: '', site: '', accent: 'green', source: 'starter', updatedAt: dateCreated },
      { id: 'ptube', name: 'PTube', category: 'Media', stage: 'Paused', progress: 30, description: 'An independent video-platform experiment.', repo: 'https://github.com/TRomeoPrince/PTube', site: '', accent: 'orange', source: 'starter', updatedAt: dateCreated }
    ],
    tasks: [
      { id: 't1', title: 'Review project priorities for the month', projectId: '', status: 'todo', priority: 'high', due: '', notes: 'Decide which project should receive the next focused work session.', createdAt: dateCreated, source: 'starter' },
      { id: 't2', title: 'Audit live deployments and recovery plans', projectId: 'taskharbor', status: 'doing', priority: 'high', due: '', notes: 'Verify services, backups, and release instructions before making changes.', createdAt: dateCreated, source: 'starter' },
      { id: 't3', title: 'Document a reusable AI handover process', projectId: '', status: 'todo', priority: 'medium', due: '', notes: 'Keep decisions, tests, unresolved risks and the next step understandable to any future assistant.', createdAt: dateCreated, source: 'starter' }
    ],
    notes: [
      { id: 'n1', title: 'The rule of continuity', category: 'Principles', content: 'Build so the next person—or the next AI—can understand the why, not only the code. Document decisions, preserve working states, and make progress portable.', pinned: true, updatedAt: dateCreated, source: 'starter' }
    ],
    transactions: [],
    capsule: {
      letter: 'Dear future me,\n\nOn December 1, 2026, I was still learning, still experimenting, and still building. The tools could change. The plan could change. But the curiosity that made me begin was mine to keep.\n\nWhatever you have achieved by the time you read this, remember the small starts. Remember to protect your peace, your integrity, and your people as carefully as your ambitions.\n\nYou were never starting from zero. You were building on everything you learned.\n\n— A note from the beginning',
      target: '2030-01-01', milestones: [], updatedAt: dateCreated
    },
    activity: [
      { id: 'a1', title: 'PRINCE OS began', detail: 'Your command center was created on December 1, 2026.', at: dateCreated, type: 'system' }
    ],
    meta: { createdAt: dateCreated, modifiedAt: dateCreated, githubSyncedAt: '' }
  };
}
export function normalizeData(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.version !== SCHEMA_VERSION) {
    throw new Error('This backup is not a supported PRINCE OS v1 file.');
  }
  const base = starterData();
  const src = raw;
  const txt = function (v, n) { return cleanText(v, n); };
  const array = function (v, max = 2500) { return Array.isArray(v) ? v.slice(0, max) : []; };
  const date = function (v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v) : localDate(); };
  const unique = function (arr) { return [...new Map(arr.map(function (x) { return [x.id, x]; })).values()]; };
  const projects = unique(array(src.projects).map(function (p) {
    return {
      id: txt(p?.id, 90) || newId(), name: txt(p?.name, 90) || 'Untitled project',
      category: txt(p?.category, 60) || 'General', stage: STAGES.includes(p?.stage) ? p.stage : 'Unsorted',
      progress: Math.round(clamp(p?.progress, 0, 100)), description: txt(p?.description, 1400),
      repo: safeUrl(p?.repo), site: safeUrl(p?.site),
      accent: ['purple','cyan','gold','pink','green','orange'].includes(p?.accent) ? p.accent : 'purple',
      source: txt(p?.source, 20) || 'manual', updatedAt: date(p?.updatedAt)
    };
  }));
  const tasks = unique(array(src.tasks, 5000).map(function (t) {
    return {
      id: txt(t?.id, 90) || newId(), title: txt(t?.title, 180) || 'Untitled mission',
      projectId: txt(t?.projectId, 90), status: TASK_STATES.includes(t?.status) ? t.status : 'todo',
      priority: ['low','medium','high'].includes(t?.priority) ? t.priority : 'medium',
      due: t?.due && /^\d{4}-\d{2}-\d{2}$/.test(t.due) ? t.due : '',
      notes: txt(t?.notes, 2500), createdAt: date(t?.createdAt), source: txt(t?.source, 20) || 'manual'
    };
  }));
  const notes = unique(array(src.notes, 3000).map(function (n) {
    return {
      id: txt(n?.id, 90) || newId(), title: txt(n?.title, 180) || 'Untitled note',
      category: txt(n?.category, 50) || 'General', content: txt(n?.content, 12000),
      pinned: Boolean(n?.pinned), updatedAt: date(n?.updatedAt), source: txt(n?.source, 20) || 'manual'
    };
  }));
  const transactions = unique(array(src.transactions, 10000).map(function (t) {
    return {
      id: txt(t?.id, 90) || newId(), label: txt(t?.label, 160) || 'Transaction',
      kind: t?.kind === 'income' ? 'income' : 'expense',
      amount: Math.round(clamp(t?.amount, 0, 1e12) * 100) / 100,
      currency: CURRENCIES.includes(t?.currency) ? t.currency : 'UGX',
      projectId: txt(t?.projectId, 90), date: date(t?.date)
    };
  }).filter(function (t) { return t.amount > 0; }));
  const milestones = unique(array(src.capsule?.milestones, 300).map(function (m) {
    return { id: txt(m?.id, 90) || newId(), title: txt(m?.title, 240) || 'Milestone', date: date(m?.date), detail: txt(m?.detail, 800) };
  }));
  const activity = unique(array(src.activity, 150).map(function (a) {
    return { id: txt(a?.id, 90) || newId(), title: txt(a?.title, 150), detail: txt(a?.detail, 350), at: date(a?.at), type: txt(a?.type, 30) };
  }));
  return {
    version: SCHEMA_VERSION,
    settings: {
      founder: txt(src.settings?.founder, 60) || base.settings.founder,
      github: txt(src.settings?.github, 60).replace(/[^a-zA-Z0-9-]/g, '') || base.settings.github,
      theme: src.settings?.theme === 'light' ? 'light' : 'dark',
      currency: CURRENCIES.includes(src.settings?.currency) ? src.settings.currency : 'UGX'
    },
    projects, tasks, notes, transactions,
    capsule: {
      letter: txt(src.capsule?.letter ?? base.capsule.letter, 10000),
      target: date(src.capsule?.target || '2030-01-01'),
      milestones, updatedAt: date(src.capsule?.updatedAt)
    },
    activity,
    meta: { createdAt: date(src.meta?.createdAt), modifiedAt: date(src.meta?.modifiedAt),
      githubSyncedAt: txt(src.meta?.githubSyncedAt, 50) }
  };
}
export function addActivity(data, title, detail, type = 'update') {
  data.activity.unshift({ id: newId(), title: cleanText(title, 150), detail: cleanText(detail, 350), at: localDate(), type });
  data.activity = data.activity.slice(0, 80);
}
export function mergePublicRepos(data, repositories) {
  let added = 0; let updated = 0;
  const byUrl = new Map(data.projects.filter(function (p) { return p.repo; }).map(function (p) { return [p.repo.replace(/\/$/, '').toLowerCase(), p]; }));
  repositories.forEach(function (repo) {
    if (!repo || repo.fork || repo.private || !repo.html_url || !safeUrl(repo.html_url)) return;
    const url = safeUrl(repo.html_url).replace(/\/$/, '');
    const existing = byUrl.get(url.toLowerCase());
    if (existing) {
      existing.updatedAt = existing.updatedAt || localDate();
      updated++;
    } else {
      const created = { id: newId(), name: cleanText(repo.name, 90) || 'Repository',
        category: 'GitHub repository', stage: 'Unsorted', progress: 0,
        description: cleanText(repo.description || 'Imported public repository — classify and describe this project.', 1400),
        repo: url, site: safeUrl(repo.homepage), accent: 'cyan', source: 'github', updatedAt: localDate() };
      data.projects.push(created);
      byUrl.set(url.toLowerCase(), created);
      added++;
    }
  });
  return { added, updated };
}
