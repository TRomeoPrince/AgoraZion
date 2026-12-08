/* Pure renderers for the navigation markup generated into index.html. */
import { NAV_GROUPS, WORKSPACES } from './registry.js';

const esc = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function renderSidebarNav(workspaces = WORKSPACES, groups = NAV_GROUPS) {
  const lines = [];
  groups.forEach((group, index) => {
    const items = workspaces.filter(w => w.nav && w.nav.group === group.id);
    if (!items.length) return;
    const cls = index === 0 ? 'sidebar-section-label' : 'sidebar-section-label sidebar-group-label';
    lines.push(`          <div class="${cls}">${esc(group.label)}</div>`);
    lines.push(`          <nav class="side-nav" aria-label="${esc(group.ariaLabel)}">`);
    for (const w of items) {
      const n = w.nav;
      lines.push(`            <a href="#/${esc(w.route)}" data-nav="${esc(w.route)}" aria-label="${esc(n.aria)}" title="${esc(n.aria)}"><span class="nav-glyph" aria-hidden="true">${n.glyph}</span><span>${esc(n.label)}</span></a>`);
    }
    lines.push('          </nav>');
  });
  return lines.join('\n');
}

export function renderMobileNav(workspaces = WORKSPACES) {
  return workspaces
    .filter(w => w.mobile)
    .sort((a, b) => a.mobile.order - b.mobile.order)
    .map(w => `      <a href="#/${esc(w.route)}" data-nav="${esc(w.route)}" aria-label="${esc(w.mobile.aria)}">${w.mobile.glyph}<small>${esc(w.mobile.label)}</small></a>`)
    .join('\n');
}

export const MARKERS = {
  sidebar: ['          <!-- registry:sidebar:start -->', '          <!-- registry:sidebar:end -->'],
  mobile: ['      <!-- registry:mobile:start -->', '      <!-- registry:mobile:end -->']
};

/* Replace the generated regions of an index.html string, keeping the file's own
   line endings (git on Windows checks files out with CRLF). */
export function applyNav(html) {
  const eol = html.includes('\r\n') ? '\r\n' : '\n';
  const swap = (source, [start, end], body) => {
    const a = source.indexOf(start), b = source.indexOf(end);
    if (a < 0 || b < a) throw new Error(`Missing markers ${start.trim()} … ${end.trim()}`);
    return source.slice(0, a + start.length) + eol + body.replace(/\n/g, eol) + eol + source.slice(b);
  };
  return swap(swap(html, MARKERS.sidebar, renderSidebarNav()), MARKERS.mobile, renderMobileNav());
}
