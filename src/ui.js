import { CATEGORIES } from './data.js';
export function escapeHTML(value = '') {
  return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
export const e = escapeHTML;
export function shortDate(iso) {
  if (!iso || iso.length === 4) return iso || 'Undated';
  const [y,m,d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(y,m-1,d));
}
export function niceDate(d = new Date()) { return new Intl.DateTimeFormat('en',{weekday:'short',month:'short',day:'numeric',year:'numeric'}).format(d).toUpperCase(); }
export function tag(category) {
  const c = CATEGORIES[category] || CATEGORIES.creative;
  return `<span class="category-tag"><span class="category-marker" style="--category-color:${c.color}"></span>${e(c.name)}</span>`;
}
export function status(s) { return `<span class="status-pill status-${e(s.toLowerCase())}"><span></span>${e(s)}</span>`; }
export function external(url, label = 'Open project') {
  return url ? `<a class="text-link" href="${e(url)}" target="_blank" rel="noopener noreferrer">${e(label)} <span aria-hidden="true">↗</span></a>` : '';
}
export function emptyState(glyph, title, desc) { return `<div class="empty-state"><span class="empty-glyph">${glyph}</span><h3>${e(title)}</h3><p>${e(desc)}</p></div>`; }
export function sectionTop(kicker, heading, desc, action = '') {
  return `<div class="section-heading"><div><div class="eyebrow">${e(kicker)}</div><h1>${heading}</h1><p>${e(desc)}</p></div>${action}</div>`;
}
