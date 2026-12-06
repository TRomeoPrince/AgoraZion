import { icon } from '../icons.js';
import { escapeHtml as E } from '../core.js';
import { sectionHeader } from '../layout.js';

export const ROLES = [
  { key: 'builder', title: 'The Builder', subtitle: 'Turn specs into working software', icon: 'terminal' },
  { key: 'architect', title: 'The Architect', subtitle: 'Design a resilient system', icon: 'layers' },
  { key: 'reviewer', title: 'The Reviewer', subtitle: 'Find risks, defects, and gaps', icon: 'shield' },
  { key: 'historian', title: 'The Historian', subtitle: 'Preserve decisions and continuity', icon: 'book' }
];
export function buildPrompt(role, project, extra) {
  const titles = {
    builder: 'Act as a senior software engineer. Build a tested, maintainable implementation from the stated requirements.',
    architect: 'Act as a pragmatic systems architect. Analyze trade-offs, interfaces, data safety, deployment, and failure modes.',
    reviewer: 'Act as an independent code and product reviewer. Identify correctness, security, performance, accessibility, and operational risks.',
    historian: 'Act as a technical project historian. Reconstruct context, decisions, changes, remaining problems, and a clean handover plan.'
  };
  const lines = [
    'PRINCE OS · AI COUNCIL BRIEF',
    titles[role] || titles.builder,
    '',
    'Project: ' + (project?.name || 'General workspace'),
    'Context: ' + (project?.description || 'No additional project description provided.'),
    'Repository: ' + (project?.repo || 'Not specified'),
    'Current classification: ' + (project?.stage || 'Not specified') + ' (verify before treating as live state)',
    '',
    'Your assignment:',
    extra?.trim() || 'Recommend the highest-value next step and explain how to verify it.',
    '',
    'Working standards:',
    '- Distinguish verified facts, assumptions, and recommendations.',
    '- Keep solutions practical, portable, and independent of one AI platform.',
    '- Protect user data, secrets, existing records, and working production deployments.',
    '- Provide concrete deliverables, tests, and rollback steps where relevant.',
    '- Never claim that changes were made or tests passed without evidence.',
    '- End with a concise handover for the next engineer or AI.',
    '',
    'If repository access is not available, request the necessary files instead of inventing their contents.'
  ];
  return lines.join('\n');
}
export function renderCouncil(data, ui) {
  const role = ui.aiRole || 'builder';
  const project = data.projects.find(function (p) { return p.id === ui.aiProject; });
  const selected = ui.aiProject || '';
  const prompt = buildPrompt(role, project, ui.aiInstruction || '');
  const roles = ROLES.map(function (r) {
    return "<button class='role-card " + (r.key === role ? 'active' : '') + "' data-ai-role='" + r.key +
      "'><span class='role-icon'>" + icon(r.icon, 20) + "</span><strong>" + r.title + "</strong><small>" +
      r.subtitle + "</small></button>";
  }).join('');
  const providers = [
    { name: 'ChatGPT', link: 'https://chatgpt.com/', initials: 'C', description: 'Open and paste your brief' },
    { name: 'Claude', link: 'https://claude.ai/', initials: 'A', description: 'Open and paste your brief' },
    { name: 'Gemini', link: 'https://gemini.google.com/', initials: 'G', description: 'Open and paste your brief' }
  ].map(function (p) {
    return "<a class='provider-link' target='_blank' rel='noopener noreferrer' href='" + p.link + "'><span class='provider-avatar'>" +
      p.initials + "</span><span><strong>" + p.name + "</strong><small>" + p.description + "</small></span>" + icon('up', 16) + "</a>";
  }).join('');
  return sectionHeader('COLLABORATE WITHOUT LOCK-IN', 'AI Council', 'One mission brief, many capable minds. Your context remains yours.') +
    "<div class='council-intro'><div class='council-symbol'>" + icon('sparkles', 34) + "</div><div><span class='eyebrow'>THE IDEA</span><h2>Different perspectives. One direction.</h2><p>Create a structured project brief for any AI assistant. No subscriptions, API keys, or hidden agent claims required.</p></div></div>" +
    "<div class='panel council-panel'><div class='panel-heading'><div><span class='eyebrow'>01 · CHOOSE A PERSPECTIVE</span><h2>Who should take the lead?</h2></div></div>" +
    "<div class='roles-grid'>" + roles + "</div>" +
    "<div class='council-fields'><label class='field'><span>Project context</span><select id='ai-project'><option value=''>General workspace</option>" +
    data.projects.map(function (p) { return "<option value='" + E(p.id) + "' " + (p.id === selected ? 'selected' : '') + ">" + E(p.name) + "</option>"; }).join('') +
    "</select></label><label class='field'><span>What should this AI work on?</span><textarea rows='4' id='ai-instruction' maxlength='3000' placeholder='Describe the specific challenge, outcome, or review you need...'>" +
    E(ui.aiInstruction || '') + "</textarea></label></div>" +
    "<div class='prompt-toolbar'><div><span class='eyebrow'>02 · READY-TO-SHARE BRIEF</span><p>Copy this and paste it into the assistant of your choice.</p></div>" +
    "<button class='btn btn-primary' data-action='copy-prompt'>" + icon('copy', 16) + " Copy prompt</button></div>" +
    "<pre id='ai-output' class='prompt-preview'>" + E(prompt) + "</pre></div>" +
    "<div class='panel providers-panel'><div class='panel-heading'><div><span class='eyebrow'>03 · CHOOSE A DESTINATION</span><h2>Your AI, your choice</h2></div></div>" +
    "<div class='provider-grid'>" + providers + "</div>" +
    "<p class='provider-disclaimer'>" + icon('info', 16) +
    " This council prepares prompts; it does not send messages, invoke model APIs, or connect AI accounts automatically.</p></div>";
}
