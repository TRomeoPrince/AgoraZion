import { icon } from '../icons.js';
import { escapeHtml as E, shortDate, relativeDays } from '../core.js';
import { sectionHeader, emptyState, projectName, pill } from '../layout.js';

const columns = [
  { status: 'todo', title: 'To do', subtitle: 'The ideas waiting for action', tone: 'todo' },
  { status: 'doing', title: 'In progress', subtitle: 'Your current focus', tone: 'doing' },
  { status: 'done', title: 'Completed', subtitle: 'Every small win counts', tone: 'done' }
];
function taskCard(t, data) {
  const relative = t.due ? relativeDays(t.due) : null;
  const dueTone = relative !== null && relative < 0 && t.status !== 'done' ? 'overdue' : '';
  return "<div class='task-card'><div class='task-card-line'><span class='priority-tag " + E(t.priority) + "'>" + E(t.priority) + " PRIORITY</span>" +
    "<button class='bare-icon' data-action='edit-task' data-id='" + E(t.id) + "' aria-label='Edit mission'>" + icon('edit', 15) + "</button></div>" +
    "<h3>" + E(t.title) + "</h3>" +
    (t.notes ? "<p>" + E(t.notes) + "</p>" : '') +
    "<div class='task-meta'><span>" + icon('folder', 13) + E(projectName(data, t.projectId)) + "</span>" +
    (t.due ? "<span class='" + dueTone + "'>" + icon('calendar', 13) + shortDate(t.due) + "</span>" : '') + "</div>" +
    "<div class='task-bottom'>" +
    (t.status === 'todo' ? "<button class='step-btn' data-action='advance-task' data-id='" + E(t.id) + "'>Start mission " + icon('arrow', 14) + "</button>" :
      t.status === 'doing' ? "<button class='step-btn' data-action='advance-task' data-id='" + E(t.id) + "'>Mark complete " + icon('check', 14) + "</button>" :
      "<span class='completed-label'>" + icon('checkcircle', 14) + " Complete</span>") +
    "</div></div>";
}
export function renderMissions(data, ui) {
  const search = (ui.search || '').toLowerCase();
  const filtered = data.tasks.filter(function (t) {
    return (t.title + ' ' + t.notes + ' ' + projectName(data, t.projectId)).toLowerCase().includes(search);
  });
  const board = columns.map(function (column) {
    const matching = filtered.filter(function (t) { return t.status === column.status; });
    return "<section class='kanban-column'><div class='kanban-head'><div><div class='kanban-title'><span class='kanban-dot " + column.tone +
      "'></span><h2>" + column.title + "</h2><span class='kanban-count'>" + matching.length +
      "</span></div><p>" + column.subtitle + "</p></div></div><div class='kanban-cards'>" +
      (matching.length ? matching.map(function (t) { return taskCard(t, data); }).join('') :
        "<div class='kanban-placeholder'>" + icon('checkcircle', 22) + "<span>Nothing here yet</span></div>") +
      "</div></section>";
  }).join('');
  return sectionHeader('EXECUTION SYSTEM', 'Mission Control', 'Make the next move visible. Turn progress into a habit.',
    "<button class='btn btn-primary' data-action='new-task'>" + icon('plus', 17) + " New mission</button>") +
    "<div class='missions-toolbar'><div class='mission-tip'>" + icon('target', 17) +
    "<span>Start a mission, move it forward, then mark it complete. No gamified pressure—just progress.</span></div>" +
    "<label class='inline-search'>" + icon('search', 17) + "<input type='search' data-search='missions' placeholder='Search missions...' value='" +
    E(ui.search || '') + "' aria-label='Search missions'></label></div><div class='kanban-board'>" + board + "</div>" +
    "<div class='missions-footer'>\"The secret of getting ahead is getting started.\" <span>— Mark Twain</span></div>";
}
