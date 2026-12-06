
import { e } from './ui.js';

export const API_BASE = 'https://echo-connect-api.echo-hub-romeo.workers.dev';
const SESSION_KEY = 'echo-connect:session:v1';
const view = { config: null, user: null, installations: [], error: '' };

function getSessionToken() {
  try { return globalThis.sessionStorage?.getItem(SESSION_KEY) || ''; } catch { return ''; }
}
function setSessionToken(value) {
  try {
    if (value) globalThis.sessionStorage?.setItem(SESSION_KEY, value);
    else globalThis.sessionStorage?.removeItem(SESSION_KEY);
  } catch {}
}
async function request(path, options = {}) {
  if (typeof fetch !== 'function') throw new Error('The Echo Connect service is not reachable in this environment.');
  const headers = new Headers(options.headers || {});
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const token = options.auth === false ? '' : getSessionToken();
  if (token) headers.set('Authorization', 'Bearer ' + token);
  const response = await fetch(API_BASE + path, { method: options.method || 'GET', headers, body: options.body });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.error || 'Echo Connect could not complete the request.');
    error.status = response.status;
    throw error;
  }
  return payload;
}
function setupGuideLink() {
  return 'https://github.com/TRomeoPrince/random2/blob/main/docs/CONNECT_SETUP.md';
}
function renderSetupRequired() {
  return `<article class="connect-card connect-setup-card">
    <div class="connect-card-top"><span class="connect-icon">⌘</span><span class="connect-status-pill pending">SETUP REQUIRED</span></div>
    <div class="eyebrow">GITHUB CONNECTOR</div><h2>One small setup step remains.</h2>
    <p>The secure connector is deployed, but its GitHub App credentials have not been added yet. The owner configures the app once; after that, other people can sign in with their own GitHub accounts and choose their own repositories.</p>
    <a class="connect-link" href="${setupGuideLink()}" target="_blank" rel="noopener noreferrer">Open the setup guide ↗</a>
  </article>`;
}
function renderSignedOut() {
  if (!view.config?.githubConfigured) return renderSetupRequired();
  return `<article class="connect-card connect-signin-card">
    <div class="connect-card-top"><span class="connect-icon">⌘</span><span class="connect-status-pill">READY TO CONNECT</span></div>
    <div class="eyebrow">YOUR GITHUB ACCOUNT</div><h2>Your repositories. Your permissions.</h2>
    <p>Sign in with GitHub to connect repositories that you own or have been granted access to. Echo uses the app's read-only repository permissions; it cannot push commits or change your code.</p>
    <button class="primary-btn" type="button" data-action="connect-github">Continue with GitHub ↗</button>
    <p class="connect-fineprint">Your GitHub access and refresh tokens stay on Echo's server, encrypted at rest. This browser receives a short-lived Echo session only.</p>
  </article>`;
}
function safeGithubUrl(value) {
  return typeof value === 'string' && value.startsWith('https://github.com/') ? value : 'https://github.com/';
}
function repoCard(repo) {
  const search = (repo.fullName + ' ' + (repo.description || '') + ' ' + (repo.language || '')).toLowerCase();
  const visibility = repo.private ? 'PRIVATE' : 'PUBLIC';
  const updated = repo.updatedAt ? new Date(repo.updatedAt).toLocaleDateString() : '';
  return `<a class="connect-repo-card" data-connect-repo data-search="${e(search)}" href="${e(safeGithubUrl(repo.url))}" target="_blank" rel="noopener noreferrer">
    <div class="connect-repo-top"><strong>${e(repo.fullName)}</strong><span class="connect-visibility ${repo.private ? 'private' : ''}">${visibility}</span></div>
    <p>${e(repo.description || 'No repository description yet.')}</p>
    <div class="connect-repo-meta"><span>${e(repo.language || 'Repository')}</span><span>${repo.stars} ★</span><span>${e(repo.defaultBranch)}</span>${updated ? `<span>Updated ${e(updated)}</span>` : ''}</div>
  </a>`;
}
function renderInstallation(installation) {
  const repos = installation.repositories || [];
  return `<section class="connect-installation">
    <div class="connect-installation-heading"><div><span class="eyebrow">CONNECTED GITHUB ACCOUNT</span><h3>${e(installation.account)}</h3></div><span class="connect-status-pill">${repos.length} REPOSITORIES</span></div>
    ${installation.error ? `<p class="connect-inline-error">${e(installation.error)}</p>` : ''}
    <div class="connect-repo-grid">${repos.map(repoCard).join('') || `<p class="connect-empty">No repositories are available from this installation yet.</p>`}</div>
  </section>`;
}
function renderConnected() {
  const user = view.user || {};
  const installations = view.installations || [];
  const installUrl = typeof view.config?.installUrl === 'string' && view.config.installUrl.startsWith('https://github.com/apps/') ? view.config.installUrl : '';
  const repositoryCount = installations.reduce((sum, item) => sum + (item.repositories?.length || 0), 0);
  return `<div class="connect-connected">
    <article class="connect-card connect-account-card">
      <div class="connect-account-profile">${user.avatarUrl ? `<img src="${e(user.avatarUrl)}" alt="" loading="lazy">` : '<span class="connect-avatar-fallback">⌘</span>'}
        <div><span class="eyebrow">SIGNED IN AS</span><h2>${e(user.name || user.login || 'GitHub user')}</h2><p>@${e(user.login || '')}</p></div>
      </div>
      <span class="connect-status-pill connected">GITHUB CONNECTED</span>
      <div class="connect-account-actions"><button class="outline-btn" type="button" data-action="refresh-github">Refresh repositories ↻</button><button class="outline-btn" type="button" data-action="logout-github">Sign out</button>${installUrl ? `<button class="primary-btn" type="button" data-action="install-github-app">Choose repositories ↗</button>` : ''}</div>
    </article>
    <div class="connect-repo-heading"><div><span class="eyebrow">YOUR REPOSITORIES</span><h2>${repositoryCount} repositories available</h2><p>Only repositories selected when installing the Echo GitHub App appear here.</p></div><label class="connect-search"><span aria-hidden="true">⌕</span><input id="connect-repo-search" type="search" placeholder="Search your repositories…" autocomplete="off"></label></div>
    ${installations.length ? installations.map(renderInstallation).join('') : `<article class="connect-card connect-empty-install"><h3>Install Echo on the repositories you want to use.</h3><p>GitHub has authorized your account, but no Echo App installation is available yet. Choose an account and select the repositories Echo may read.</p>${installUrl ? `<button class="primary-btn" type="button" data-action="install-github-app">Install Echo GitHub App ↗</button>` : '<p class="connect-fineprint">The app owner still needs to add the GitHub App slug in the Cloudflare Worker settings.</p>'}</article>`}
    <p class="connect-fineprint">Echo Connect is read-only. To remove access completely, sign out here and revoke the Echo GitHub App from your GitHub settings.</p>
  </div>`;
}
function renderError(message) {
  return `<article class="connect-card connect-error-card"><span class="connect-status-pill pending">CONNECTION ISSUE</span><h2>We couldn't reach Echo Connect.</h2><p>${e(message)}</p><button class="outline-btn" type="button" data-action="refresh-github">Try again ↻</button></article>`;
}
export function renderConnectPage() {
  return `<div class="connect-page" data-theme-source="echo">
  <section class="connect-hero section-heading">
    <div><div class="eyebrow">ECHO / CONNECT</div><h1>Connect your accounts <em>with confidence.</em></h1>
      <p>A secure bridge between Echo and the tools you already use. Each person connects their own accounts; one person's repositories and credentials are never shared with another.</p></div>
    <div class="connect-hero-mark" aria-hidden="true">⌘</div>
  </section>
  <section id="connect-status-panel" class="connect-status-panel" aria-live="polite">
    <article class="connect-card"><div class="connect-loading"><span class="connect-spinner"></span><p>Checking your connection…</p></div></article>
  </section>
  <section class="connect-principles">
    <div><span>01</span><h3>Separate accounts</h3><p>Every connection belongs to the person who authorized it.</p></div>
    <div><span>02</span><h3>Read-only by default</h3><p>Echo can inspect selected repositories, not push code or change settings.</p></div>
    <div><span>03</span><h3>Independent workspaces</h3><p>CONTINUUM, LUMEN, Little Universe and Glowkeep keep their own data.</p></div>
  </section>
  </div>`;
}
export async function loadConnectPage(root = document, toast = () => {}) {
  const panel = root.querySelector('#connect-status-panel');
  if (!panel) return;
  panel.innerHTML = `<article class="connect-card"><div class="connect-loading"><span class="connect-spinner"></span><p>Checking your connection…</p></div></article>`;
  try {
    view.config = await request('/api/config', { auth: false });
    view.user = null;
    view.installations = [];
    const token = getSessionToken();
    if (token && view.config.githubConfigured) {
      try {
        const auth = await request('/api/auth/me');
        view.user = auth.user;
        const result = await request('/api/github/installations');
        view.installations = await Promise.all((result.installations || []).map(async installation => {
          try {
            const repos = await request('/api/github/repositories?installation_id=' + encodeURIComponent(installation.id));
            return { ...installation, repositories: repos.repositories || [], totalCount: repos.totalCount || 0, error: '' };
          } catch (error) {
            return { ...installation, repositories: [], totalCount: 0, error: error.message || 'Could not load repositories.' };
          }
        }));
      } catch (error) {
        if (error.status === 401) setSessionToken('');
        view.error = error.message || '';
      }
    }
    panel.innerHTML = view.user ? renderConnected() : renderSignedOut();
    if (view.error) {
      panel.insertAdjacentHTML('afterbegin', `<p class="connect-inline-error">${e(view.error)}</p>`);
      view.error = '';
    }
  } catch (error) {
    panel.innerHTML = renderError(error.message || 'The API is currently unavailable.');
  }
}
export function updateConnectRepoSearch(root = document, query = '') {
  const normalized = String(query).trim().toLowerCase();
  root.querySelectorAll('[data-connect-repo]').forEach(card => {
    card.hidden = Boolean(normalized) && !(card.dataset.search || '').includes(normalized);
  });
}
export async function handleConnectAction(action, toast = () => {}, root = document) {
  if (action === 'connect-github') {
    if (!view.config) {
      try { view.config = await request('/api/config', { auth: false }); } catch (error) { toast(error.message, 'error'); return; }
    }
    if (!view.config.githubConfigured) { toast('The GitHub App still needs to be configured by the Echo owner.', 'error'); return; }
    globalThis.location.href = API_BASE + '/auth/github/start';
    return;
  }
  if (action === 'install-github-app') {
    const url = view.config?.installUrl;
    if (!url || !url.startsWith('https://github.com/apps/')) { toast('The GitHub App installation link is not configured yet.', 'error'); return; }
    globalThis.location.href = url;
    return;
  }
  if (action === 'refresh-github') {
    await loadConnectPage(root, toast);
    toast('GitHub repository access refreshed.');
    return;
  }
  if (action === 'logout-github') {
    try { await request('/api/auth/logout', { method: 'POST' }); } catch {}
    setSessionToken('');
    view.user = null;
    view.installations = [];
    await loadConnectPage(root, toast);
    toast('You have signed out of Echo Connect.');
  }
}
export async function finishConnectOAuth() {
  if (!globalThis.location?.search) return false;
  const params = new URLSearchParams(globalThis.location.search);
  const loginCode = params.get('echo_login');
  const authError = params.get('echo_error');
  if (!loginCode && !authError) return false;
  try {
    if (authError) view.error = authError;
    else {
      const result = await request('/api/auth/exchange', { method: 'POST', body: JSON.stringify({ code: loginCode }), auth: false });
      setSessionToken(result.sessionToken);
      view.user = result.user;
      view.error = '';
    }
  } catch (error) {
    view.error = error.message || 'GitHub sign-in could not be completed.';
  } finally {
    const cleanUrl = (globalThis.location.pathname || '/') + (globalThis.location.hash || '#/connect');
    globalThis.history?.replaceState(null, '', cleanUrl);
  }
  return true;
}