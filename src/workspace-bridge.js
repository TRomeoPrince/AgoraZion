/* Agora Zion workspace bridge.
   Provides a small, same-origin contract for embedded first-party workspaces.
   Workspace data remains in each module's existing storage namespace. */
const embedded = new URLSearchParams(location.search).get('embed') === '1' && window.parent !== window;
if (embedded) {
  window.addEventListener('message', event => {
    if (event.origin !== location.origin || event.source !== window.parent || event.data?.type !== 'agora:theme') return;
    const theme = event.data.theme;
    const allowed = ['light','dark','continuum-light','continuum-dark','little-universe-light','little-universe-dark'];
    if (!allowed.includes(theme)) return;
    document.documentElement.dataset.agoraTheme = theme;
    window.dispatchEvent(new CustomEvent('agora:appearance', { detail: { theme } }));
  });
  window.parent.postMessage({ type: 'agora:workspace-ready', module: location.pathname.split('/').filter(Boolean)[0] || 'workspace' }, location.origin);
}
export { embedded };
