/* Agora Zion workspace bridge.
   Provides a same-origin appearance contract for embedded first-party workspaces.
   Workspace data remains in each module's existing storage namespace. */
const embedded = new URLSearchParams(location.search).get('embed') === '1' && window.parent !== window;
const ALLOWED_THEMES = [
  'light',
  'dark',
  'continuum-light',
  'continuum-dark',
  'little-universe-light',
  'little-universe-dark'
];

if (embedded) {
  window.addEventListener('message', event => {
    if (event.origin !== location.origin || event.source !== window.parent || event.data?.type !== 'agora:theme') return;

    const theme = event.data.theme;
    if (!ALLOWED_THEMES.includes(theme)) return;

    // CONTINUUM's embedded theme selectors use the agora-* namespace.
    // Publish the value before dispatching so the workspace can also read it
    // on its next render, while CSS updates immediately without a reload.
    window.__agoraTheme = theme;
    window.__agoraThemeTokens = event.data.tokens && typeof event.data.tokens === 'object' && !Array.isArray(event.data.tokens)
      ? event.data.tokens
      : null;
    document.documentElement.dataset.agoraTheme = theme;
    document.documentElement.dataset.theme = 'agora-' + theme;
    window.dispatchEvent(new CustomEvent('agora:appearance', { detail: { theme } }));
  });

  window.parent.postMessage({
    type: 'agora:workspace-ready',
    module: location.pathname.split('/').filter(Boolean)[0] || 'workspace'
  }, location.origin);
}

export { embedded };
