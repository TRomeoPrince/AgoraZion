import { isTheme } from './themes.js';

const embedded = new URLSearchParams(location.search).get('embed') === '1' && window.parent !== window;
let privacyPermissions = { search: false, ai: false };
let contextProvider = null;

function publishWorkspaceContext() {
  if (!embedded || !contextProvider) return;
  let payload = {};
  try { payload = contextProvider() || {}; } catch { payload = {}; }
  const message = {
    type: 'agora:workspace-context',
    version: 1,
    searchEntries: privacyPermissions.search && Array.isArray(payload.searchEntries) ? payload.searchEntries : [],
    aiContext: privacyPermissions.ai && typeof payload.aiContext === 'string' ? payload.aiContext : ''
  };
  window.parent.postMessage(message, location.origin);
}

if (embedded) {
  window.addEventListener('message', event => {
    if (event.origin !== location.origin || event.source !== window.parent || !event.data) return;
    if (event.data.type === 'agora:theme') {
      const theme = event.data.theme;
      if (!isTheme(theme)) return;
      const tokens = event.data.tokens && typeof event.data.tokens === 'object' && !Array.isArray(event.data.tokens)
        ? event.data.tokens : null;
      window.__agoraTheme = theme;
      window.__agoraThemeTokens = tokens;
      document.documentElement.dataset.agoraTheme = theme;
      document.documentElement.dataset.theme = 'agora-' + theme;
      window.dispatchEvent(new CustomEvent('agora:appearance', { detail: { theme, tokens } }));
      return;
    }
    if (event.data.type === 'agora:privacy-permissions' && event.data.version === 1) {
      const value = event.data.permissions || {};
      privacyPermissions = { search: value.search === true, ai: value.ai === true };
      publishWorkspaceContext();
    }
    if (event.data.type === 'agora:context-refresh' && event.data.version === 1) publishWorkspaceContext();
  });

  window.parent.postMessage({
    type: 'agora:workspace-ready',
    module: location.pathname.split('/').filter(Boolean)[0] || 'workspace'
  }, location.origin);
}

export function registerWorkspaceContextProvider(provider) {
  contextProvider = typeof provider === 'function' ? provider : null;
  publishWorkspaceContext();
}
export function refreshWorkspaceContext() { publishWorkspaceContext(); }

/* Only a generic workspace-change signal crosses the iframe boundary. Record titles,
   notes, letters, task contents and other private payloads are never included. */
export function publishWorkspaceActivity() {
  if (!embedded) return;
  window.parent.postMessage({ type: 'agora:workspace-activity', version: 1, action: 'updated' }, location.origin);
}
export { embedded };
