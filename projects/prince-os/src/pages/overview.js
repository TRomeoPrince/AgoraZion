import { icon } from '../icons.js';
import { escapeHtml as E, getStats, formatMoney, sumTransactions, daysTo2030, shortDate } from '../core.js';
import { pill, projectName, shortActivity, dataNote } from '../layout.js';

function metric(iconName, label, value, detail, tone) {
  return "<div class='metric-card'><div class='metric-top'><span class='metric-icon " + tone + "'>" + icon(iconName, 20) +
    "</span>" + icon('up', 15, 'metric-corner') + "</div><div class='metric-value'>" + E(value) +
    "</div><div class='metric-label'>" + E(label) + "</div><div class='metric-detail'>" + E(detail) + "</div></div>";
}
export function renderOverview(data) {
  const stats = getStats(data);
  const currency = data.settings.currency;
  const balances = sumTransactions(data.transactions, currency);
  const topTasks = data.tasks.filter(function (t) { return t.status !== 'done'; })
    .sort(function (a, b) {
      const priority = { high: 0, medium: 1, low: 2 };
      return priority[a.priority] - priority[b.priority];
    }).slice(0, 4);
  const pulse = data.projects.filter(function (p) { return p.stage !== 'Paused'; }).slice(0, 4);
  const greeting = new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 17 ? 'Good afternoon' : 'Good evening';
  const tasks = topTasks.length ? topTasks.map(function (t) {
    return "<button class='next-task' data-action='edit-task' data-id='" + E(t.id) + "'><span class='task-check'>" + icon('circle', 18) +
      "</span><span><strong>" + E(t.title) + "</strong><small>" + E(projectName(data, t.projectId)) + "</small></span>" +
      "<span class='priority-indicator " + E(t.priority) + "'></span></button>";
  }).join('') : "<div class='small-empty'>Your mission list is clear. Add a new goal.</div>";
  const projects = pulse.length ? pulse.map(function (p) {
    return "<div class='pulse-row'><div class='project-emblem " + E(p.accent) + "'>" + E(p.name.slice(0, 2).toUpperCase()) +
      "</div><div class='pulse-name'><strong>" + E(p.name) + "</strong><small>" + E(p.category) + "</small></div>" +
      "<div class='pulse-progress'><div class='progress-track'><div class='progress-fill " + E(p.accent) +
      "' style='width:" + p.progress + "%'></div></div><span>" + p.progress + "%</span></div></div>";
  }).join('') : "<div class='small-empty'>Add a project to see its pulse.</div>";
  return "<div class='overview-enter'>" +
    "<div class='welcome-line'><div class='eyebrow'><span class='live-dot'></span> YOUR PERSONAL HEADQUARTERS</div><p>" +
    E(greeting + ', ' + data.settings.founder) + " <span aria-hidden='true'>✦</span></p></div>" +
    "<section class='hero'><div class='hero-copy'><div class='hero-badge'>" + icon('sparkles', 14) + " THE NEXT CHAPTER</div>" +
    "<h1>Build what <em>outlives</em><br>the moment.</h1><p>One home for every idea, every breakthrough, and every unfinished dream. Keep the vision. Own the journey.</p>" +
    "<div class='hero-actions'><button class='btn btn-white' data-nav='missions'>Continue the mission " + icon('arrow', 17) +
    "</button><button class='btn btn-hero-outline' data-nav='capsule'>Open the time capsule " + icon('up', 15) +
    "</button></div></div><div class='hero-art' aria-hidden='true'><div class='orbit orbit-a'></div><div class='orbit orbit-b'></div>" +
    "<div class='orbit orbit-c'></div><div class='orbit-node orbit-n1'></div><div class='orbit-node orbit-n2'></div>" +
    "<div class='orbit-node orbit-n3'></div><div class='hero-core'><span>PRINCE</span><strong>OS</strong></div>" +
    "<div class='orbit-caption caption-top'>IDEAS → IMPACT</div><div class='orbit-caption caption-bottom'>BUILD · LEARN · EVOLVE</div></div></section>" +
    dataNote() +
    "<div class='metrics-grid'>" +
    metric('layers', 'Active projects', String(stats.activeProjects), stats.projects + ' in your workspace', 'violet') +
    metric('target', 'Open missions', String(stats.openTasks), stats.completedTasks + ' completed', 'blue') +
    metric('wallet', 'Recorded net · ' + currency, formatMoney(balances.net, currency), 'Manually recorded; no bank connected', 'amber') +
    metric('book', 'Knowledge notes', String(stats.notes), 'Ideas worth keeping', 'green') +
    "</div><div class='dashboard-grid'><div class='dashboard-primary'>" +
    "<section class='panel'><div class='panel-heading'><div><span class='eyebrow'>YOUR PRIORITIES</span><h2>The next move</h2></div>" +
    "<button class='text-action' data-nav='missions'>All missions " + icon('arrow', 15) + "</button></div><div class='next-tasks'>" +
    tasks + "</div><button class='wide-add' data-action='new-task'>" + icon('plus', 18) + " Add a mission</button></section>" +
    "<section class='panel'><div class='panel-heading'><div><span class='eyebrow'>YOUR PORTFOLIO</span><h2>Project pulse</h2></div>" +
    "<button class='text-action' data-nav='projects'>Explore all " + icon('arrow', 15) + "</button></div><div class='pulse-list'>" +
    projects + "</div></section></div><aside class='dashboard-secondary'>" +
    "<section class='panel activity-panel'><div class='panel-heading'><div><span class='eyebrow'>THE JOURNEY</span><h2>Recent activity</h2></div>" +
    icon('activity', 19) + "</div><div class='activity-list'>" + shortActivity(data, 5) + "</div></section>" +
    "<section class='countdown-card'><div class='countdown-icon'>" + icon('hourglass', 21) + "</div>" +
    "<span class='eyebrow'>A LETTER TO YOUR FUTURE SELF</span><h2>" + daysTo2030() + "<small> days</small></h2>" +
    "<p>Until January 1, 2030. What would you want that version of you to remember?</p>" +
    "<button class='text-action' data-nav='capsule'>Write your legacy " + icon('arrow', 16) + "</button></section></aside></div>" +
    "<div class='motto-bar'><span>" + icon('heart', 17) + "</span><p>\"You are not starting from zero. You are building on everything you have learned.\"</p><small>— A reminder for every new beginning</small></div>" +
    "</div>";
}
