import { icon } from '../icons.js';
import { escapeHtml as E } from '../core.js';
import { sectionHeader, pill, emptyState, dataNote } from '../layout.js';
const statusTone = { Unsorted: 'neutral', Idea: 'idea', Building: 'building', Live: 'live', Paused: 'paused' };

export function renderProjects(data, ui) {
  const search = (ui.search || '').toLowerCase();
  const stage = ui.stage || 'All';
  const projects = data.projects.filter(function (p) {
    return (stage === 'All' || p.stage === stage) &&
      (p.name + ' ' + p.category + ' ' + p.description).toLowerCase().includes(search);
  });
  const counts = data.projects.reduce(function (a, p) { a[p.stage] = (a[p.stage] || 0) + 1; return a; }, {});
  const filter = ['All', 'Building', 'Live', 'Idea', 'Paused', 'Unsorted'].map(function (s) {
    const count = s === 'All' ? data.projects.length : (counts[s] || 0);
    return "<button class='filter-chip " + (stage === s ? 'selected' : '') + "' data-stage='" + s + "'>" +
      E(s) + " <span>" + count + "</span></button>";
  }).join('');
  const cards = projects.map(function (p) {
    return "<article class='project-card'><div class='project-card-top'><div class='project-large-emblem " + E(p.accent) + "'>" +
      E(p.name.slice(0, 2).toUpperCase()) + "</div><div class='project-top-meta'>" +
      pill(p.stage, statusTone[p.stage]) + "</div></div><span class='eyebrow'>" + E(p.category) + "</span>" +
      "<h3>" + E(p.name) + "</h3><p class='project-desc'>" + E(p.description || 'No description added yet.') + "</p>" +
      "<div class='project-card-bottom'><div class='project-progress-label'><span>Progress estimate</span><b>" + p.progress +
      "%</b></div><div class='progress-track'><div class='progress-fill " + E(p.accent) +
      "' style='width:" + p.progress + "%'></div></div><div class='project-actions'>" +
      (p.repo ? "<a class='small-link' href='" + E(p.repo) + "' target='_blank' rel='noopener noreferrer' aria-label='Open GitHub repository'>" + icon('github', 17) + "</a>" : '') +
      (p.site ? "<a class='small-link' href='" + E(p.site) + "' target='_blank' rel='noopener noreferrer' aria-label='Open project website'>" + icon('up', 17) + "</a>" : '') +
      "<span class='project-source'>" + E(p.source === 'github' ? 'PUBLIC GITHUB IMPORT' : p.source === 'starter' ? 'STARTER RECORD' : 'CUSTOM') +
      "</span><button class='card-open' data-action='edit-project' data-id='" + E(p.id) + "'>Open " +
      icon('arrow', 15) + "</button></div></div></article>";
  }).join('');
  return sectionHeader('THE EMPIRE', 'My Empire', 'Every project has a place. Give each one a direction.', 
    "<button class='btn btn-ghost' data-action='sync-github' " + (ui.syncing ? 'disabled' : '') + ">" +
    icon('refresh', 17) + (ui.syncing ? 'Syncing...' : 'Refresh public GitHub') +
    "</button><button class='btn btn-primary' data-action='new-project'>" + icon('plus', 17) + " New project</button>") +
    dataNote() +
    "<div class='toolbar'><div class='filter-group'>" + filter + "</div><label class='inline-search'>" + icon('search', 17) +
    "<input type='search' data-search='projects' aria-label='Search projects' placeholder='Find a project...' value='" + E(ui.search || '') +
    "'></label></div>" +
    "<div class='projects-grid'>" + (cards || emptyState('layers', 'No projects match', 'Try a different filter, or add your first project.', 'new-project', 'New project')) +
    "</div><div class='source-note'>" + icon('shield', 17) +
    "<span>GitHub sync reads only public repositories. It does not access private repos, deployment secrets, or write to GitHub. Manual edits stay local.</span>" +
    (data.meta.githubSyncedAt ? "<small>Last public sync: " + E(data.meta.githubSyncedAt) + "</small>" : '') + "</div>";
}
