import { icon } from './icons.js';
import { escapeHtml as E, STAGES, localDate, CURRENCIES } from './core.js';
import { field, textareaField, selectField, dialogActions } from './layout.js';

function projectsOptions(data, current) {
  return [{ value: '', label: 'General / unassigned' }].concat(data.projects.map(function (p) {
    return { value: p.id, label: p.name };
  }));
}
function projectForm(data, item) {
  const isEdit = Boolean(item);
  const p = item || { name: '', category: 'General', stage: 'Idea', progress: 0, description: '', repo: '', site: '', accent: 'purple' };
  return "<form class='stack-form' data-form='project' data-id='" + E(p.id || '') + "'>" +
    field('Project name', 'name', p.name, { required: true, max: 90, placeholder: 'What are you building?' }) +
    "<div class='form-cols'>" + field('Category', 'category', p.category, { max: 60 }) +
    selectField('Stage', 'stage', p.stage, STAGES) + "</div>" +
    textareaField('Description', 'description', p.description, 1400) +
    "<div class='form-cols'>" + field('Progress estimate (0–100%)', 'progress', p.progress, { type: 'number', extra: "min='0' max='100' step='1'" }) +
    selectField('Card accent', 'accent', p.accent, ['purple','cyan','gold','pink','green','orange']) + "</div>" +
    field('GitHub repository URL (optional)', 'repo', p.repo, { type: 'url', max: 400, placeholder: 'https://github.com/...' }) +
    field('Website URL (optional)', 'site', p.site, { type: 'url', max: 400, placeholder: 'https://...' }) +
    (isEdit ? "<div class='form-danger'><button type='button' class='text-danger' data-action='delete-project' data-id='" +
      E(p.id) + "'>" + icon('trash', 15) + " Delete project</button></div>" : '') +
    dialogActions(isEdit ? 'Save changes' : 'Create project') + "</form>";
}
function taskForm(data, item) {
  const isEdit = Boolean(item);
  const t = item || { title: '', projectId: '', status: 'todo', priority: 'medium', due: '', notes: '' };
  return "<form class='stack-form' data-form='task' data-id='" + E(t.id || '') + "'>" +
    field('What needs to be done?', 'title', t.title, { required: true, max: 180, placeholder: 'Name the next action' }) +
    selectField('Project', 'projectId', t.projectId, projectsOptions(data)) +
    "<div class='form-cols'>" + selectField('Status', 'status', t.status, [
      { value: 'todo', label: 'To do' }, { value: 'doing', label: 'In progress' }, { value: 'done', label: 'Completed' } ]) +
    selectField('Priority', 'priority', t.priority, ['low','medium','high']) + "</div>" +
    field('Due date (optional)', 'due', t.due, { type: 'date', max: 10 }) +
    textareaField('Notes / definition of done', 'notes', t.notes, 2500) +
    (isEdit ? "<div class='form-danger'><button type='button' class='text-danger' data-action='delete-task' data-id='" +
      E(t.id) + "'>" + icon('trash', 15) + " Delete mission</button></div>" : '') +
    dialogActions(isEdit ? 'Save mission' : 'Create mission') + "</form>";
}
function transactionForm(data) {
  return "<form class='stack-form' data-form='transaction'>" +
    field('Description', 'label', '', { required: true, max: 160, placeholder: 'What was this for?' }) +
    "<div class='form-cols'>" + selectField('Type', 'kind', 'expense', [{ value: 'income', label: 'Income' }, { value: 'expense', label: 'Expense' }]) +
    selectField('Currency', 'currency', data.settings.currency, CURRENCIES) + "</div>" +
    field('Amount (positive)', 'amount', '', { required: true, type: 'number', extra: "min='0.01' max='1000000000000' step='0.01'" }) +
    "<div class='form-cols'>" + field('Date', 'date', localDate(), { required: true, type: 'date', max: 10 }) +
    selectField('Project (optional)', 'projectId', '', projectsOptions(data)) + "</div>" + dialogActions('Add transaction') + "</form>";
}
function noteForm(item) {
  const isEdit = Boolean(item);
  const n = item || { title: '', category: 'Ideas', content: '', pinned: false };
  return "<form class='stack-form' data-form='note' data-id='" + E(n.id || '') + "'>" +
    field('Note title', 'title', n.title, { required: true, max: 180 }) +
    field('Category', 'category', n.category, { required: true, max: 50, placeholder: 'Ideas, research, decisions...' }) +
    textareaField('Your note', 'content', n.content, 12000) +
    "<label class='checkbox-line'><input type='checkbox' name='pinned' " + (n.pinned ? 'checked' : '') + "> Pin to top</label>" +
    (isEdit ? "<div class='form-danger'><button type='button' class='text-danger' data-action='delete-note' data-id='" +
      E(n.id) + "'>" + icon('trash', 15) + " Delete note</button></div>" : '') +
    dialogActions(isEdit ? 'Save note' : 'Save thought') + "</form>";
}
function letterForm(data) {
  return "<form class='stack-form' data-form='letter'><p class='form-intro'>Write to your future self. Your words are stored on this device and included in your JSON backups.</p>" +
    textareaField('My letter for 2030', 'letter', data.capsule.letter, 10000, 'This time capsule is symbolic, not encrypted.') +
    dialogActions('Save the letter') + "</form>";
}
function milestoneForm() {
  return "<form class='stack-form' data-form='milestone'>" +
    field('Milestone', 'title', '', { required: true, max: 240, placeholder: 'A launch, a lesson, a turning point...' }) +
    field('When did it happen?', 'date', localDate(), { type: 'date', required: true, max: 10 }) +
    textareaField('Why does it matter?', 'detail', '', 800) + dialogActions('Save milestone') + "</form>";
}
export function renderDialog(data, modal) {
  if (!modal) return null;
  const item = (collection) => data[collection].find(function (v) { return v.id === modal.id; });
  switch (modal.type) {
    case 'new-project': return { title: 'Create a project', content: projectForm(data, null) };
    case 'edit-project': return item('projects') ? { title: 'Project details', content: projectForm(data, item('projects')) } : null;
    case 'new-task': return { title: 'Add a mission', content: taskForm(data, null) };
    case 'edit-task': return item('tasks') ? { title: 'Mission details', content: taskForm(data, item('tasks')) } : null;
    case 'new-transaction': return { title: 'Record a transaction', content: transactionForm(data) };
    case 'new-note': return { title: 'Save a thought', content: noteForm(null) };
    case 'edit-note': return item('notes') ? { title: 'Knowledge note', content: noteForm(item('notes')) } : null;
    case 'edit-letter': return { title: 'Letter to 2030', content: letterForm(data) };
    case 'new-milestone': return { title: 'Record a milestone', content: milestoneForm() };
    default: return null;
  }
}
