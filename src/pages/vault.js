import { icon } from '../icons.js';
import { escapeHtml as E, shortDate } from '../core.js';
import { sectionHeader, emptyState } from '../layout.js';
export function renderVault(data, ui) {
  const search = (ui.search || '').toLowerCase();
  const categories = ['All', ...new Set(data.notes.map(function (n) { return n.category; }))];
  const current = ui.noteCategory || 'All';
  const notes = data.notes.filter(function (n) {
    return (current === 'All' || n.category === current) &&
      (n.title + ' ' + n.category + ' ' + n.content).toLowerCase().includes(search);
  }).slice().sort(function (a, b) { return Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt); });
  const chips = categories.map(function (c) {
    return "<button class='filter-chip " + (c === current ? 'selected' : '') + "' data-note-category='" +
      E(c) + "'>" + E(c) + "</button>";
  }).join('');
  const cards = notes.map(function (n) {
    return "<article class='note-card'><div class='note-top'><span class='note-category'>" + icon('book', 14) + E(n.category) +
      "</span><button class='bare-icon " + (n.pinned ? 'is-pinned' : '') + "' data-action='pin-note' data-id='" +
      E(n.id) + "' title='" + (n.pinned ? 'Unpin' : 'Pin') + " note' aria-label='Toggle pin'>" +
      icon('pin', 17) + "</button></div><h3>" + E(n.title) + "</h3><p>" + E(n.content.slice(0, 230)) +
      (n.content.length > 230 ? '…' : '') + "</p><div class='note-foot'><span>" + shortDate(n.updatedAt) +
      "</span><button class='text-action' data-action='edit-note' data-id='" + E(n.id) +
      "'>Read / edit " + icon('arrow', 15) + "</button></div></article>";
  }).join('');
  return sectionHeader('YOUR SECOND BRAIN', 'My Brain', 'Save the reasoning behind your work, not only the outcome.',
    "<button class='btn btn-primary' data-action='new-note'>" + icon('plus', 17) + " New note</button>") +
    "<div class='vault-intro'><span class='vault-intro-icon'>" + icon('sparkles', 23) +
    "</span><div><strong>Ideas deserve a safe place to land.</strong><p>Engineering notes, strategies, lessons, decisions, and things worth remembering. Search them all here.</p></div></div>" +
    "<div class='toolbar'><div class='filter-group'>" + chips + "</div><label class='inline-search'>" + icon('search', 17) +
    "<input type='search' data-search='vault' aria-label='Search notes' placeholder='Search your memory...' value='" + E(ui.search || '') +
    "'></label></div><div class='notes-grid'>" + (cards || emptyState('book', 'Nothing in this view', 'Save a thought or try another search.', 'new-note', 'New note')) +
    "</div><p class='footnote'>" + icon('lock', 15) + " Notes stay in this browser unless you export your workspace. Avoid keeping passwords or sensitive secrets here.</p>";
}
