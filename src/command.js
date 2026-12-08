/* ECHO Command: the list of things the palette can do. Pure data; execution is
   delegated to the shell, which reuses its existing click actions. */
import { WORKSPACES } from './registry.js';
import { THEMES, THEME_LABELS } from './themes.js';
import { scoreEntry } from './search.js';

export function buildCommands() {
  const commands = [];
  for (const w of WORKSPACES) {
    if (!w.nav && !w.mobile && w.route !== 'prince-ai') continue;
    commands.push({ id: `go:${w.route}`, group: 'Go to', title: `Open ${w.label}`, subtitle: '', keywords: `${w.route} ${w.nav?.label || ''} ${w.mobile?.label || ''}`, run: { type: 'route', route: w.route } });
  }
  const create = [['new-project', 'New project', 'universe'], ['new-idea', 'New idea', 'lab'], ['new-milestone', 'Record a milestone', 'timeline'], ['new-letter', 'Write a letter', 'vault'], ['new-tool', 'Add a tool', 'tools']];
  for (const [action, title] of create) commands.push({ id: `do:${action}`, group: 'Create', title, subtitle: '', keywords: action.replace('-', ' '), run: { type: 'action', action } });
  for (const theme of THEMES) commands.push({ id: `theme:${theme}`, group: 'Appearance', title: `Switch to ${THEME_LABELS[theme]}`, subtitle: 'Appearance', keywords: `theme appearance ${theme}`, run: { type: 'action', action: 'set-theme', dataset: { theme } } });
  commands.push({ id: 'do:export', group: 'Data', title: 'Export a backup', subtitle: 'Download your Echo data', keywords: 'backup download save export', run: { type: 'action', action: 'export' } });
  return commands;
}

export function rankCommands(commands, query, limit = 8) {
  if (!String(query || '').trim()) return commands.filter(c => c.group === 'Go to').slice(0, limit);
  return commands
    .map((command, order) => ({ command, order, score: scoreEntry(command, query) }))
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, limit)
    .map(item => item.command);
}
