/* Agora Zion workspace registry: the single list of routes and destinations.
   Data only: no DOM and no functions, so any module or test can import it.

   Drives: page titles and route validation (src/app.js), the Overview galaxy,
   and the generated navigation markup in index.html (see src/nav.js and
   scripts/sync-nav.mjs). tests/registry.test.js guards against drift.

   Adding a destination: add an entry here, add its view function to `views`
   in render() in src/app.js, run `npm run sync-nav`, bump the cache in sw.js. */

export const NAV_GROUPS = Object.freeze([
  { id: 'command', label: 'COMMAND CENTRE', ariaLabel: 'Command centre' },
  { id: 'workspaces', label: 'WORKSPACES', ariaLabel: 'Workspaces' },
  { id: 'knowledge', label: 'KNOWLEDGE', ariaLabel: 'Knowledge' },
  { id: 'connections', label: 'CONNECTIONS', ariaLabel: 'Connections' },
  { id: 'system', label: 'SYSTEM', ariaLabel: 'System' }
]);

/* Fields
   route    hash route and data-nav value
   label    page title / breadcrumb
   nav      sidebar entry or null: { group, label, glyph, aria }
   mobile   bottom-nav entry or null: { order, label, glyph, aria }
   galaxy   Overview planet or null: { order, name, description, color, orbit, phase }
   Sidebar order is array order. */
export const WORKSPACES = Object.freeze([
  { route: 'home', label: 'Overview',
    nav: { group: 'command', label: 'Overview', glyph: '⌂', aria: 'Overview' },
    mobile: { order: 1, label: 'Home', glyph: '⌂', aria: 'Overview' }, galaxy: null },
  { route: 'universe', label: 'The Universe',
    nav: { group: 'command', label: 'The Universe', glyph: '✧', aria: 'The Universe' },
    mobile: { order: 2, label: 'Universe', glyph: '✧', aria: 'Universe' }, galaxy: null },

  { route: 'tools', label: 'Workspace Directory',
    nav: { group: 'workspaces', label: 'Workspace Directory', glyph: '▦', aria: 'Workspace Directory' },
    mobile: { order: 3, label: 'Directory', glyph: '▦', aria: 'Directory' }, galaxy: null },
  { route: 'engineering', label: 'Engineering Memory',
    nav: { group: 'workspaces', label: 'Engineering Memory', glyph: '⌘', aria: 'Engineering Memory' },
    mobile: { order: 6, label: 'Engineering', glyph: '⌘', aria: 'Engineering Memory' },
    galaxy: { order: 2, name: 'Engineering Memory', description: 'Architecture, decisions and technical continuity.', color: '#38bdf8', orbit: 1, phase: Math.PI } },
  { route: 'prince-os', label: 'Founder OS',
    nav: { group: 'workspaces', label: 'Founder OS', glyph: '✦', aria: 'Founder OS' },
    mobile: { order: 7, label: 'Founder OS', glyph: '✦', aria: 'Founder OS' },
    galaxy: { order: 1, name: 'Founder OS', description: 'Your founder command centre.', color: '#e8a83e', orbit: 1, phase: 0.2 } },
  { route: 'little-universe', label: 'Little Universe',
    nav: { group: 'workspaces', label: 'Little Universe', glyph: '✳', aria: 'Little Universe' },
    mobile: { order: 8, label: 'Little Universe', glyph: '✳︎', aria: 'Little Universe' },
    galaxy: { order: 4, name: 'Little Universe', description: 'Friendship, gratitude and shared memories.', color: '#d58ad8', orbit: 2, phase: 4.2 } },
  { route: 'lumen', label: 'LUMEN · Keepsakes',
    nav: { group: 'workspaces', label: 'LUMEN · Keepsakes', glyph: '✦', aria: 'LUMEN keepsakes' },
    mobile: { order: 9, label: 'LUMEN', glyph: '✦', aria: 'LUMEN keepsakes' },
    galaxy: { order: 3, name: 'LUMEN · Keepsakes', description: 'A quiet garden for moments worth keeping.', color: '#eee6d2', orbit: 2, phase: 1.1 } },

  { route: 'lab', label: 'Idea Laboratory',
    nav: { group: 'knowledge', label: 'Idea Laboratory', glyph: '✳', aria: 'Idea Laboratory' },
    mobile: { order: 10, label: 'Idea Lab', glyph: '✳︎', aria: 'Idea Laboratory' },
    galaxy: { order: 5, name: 'Idea Laboratory', description: 'Explore ideas, experiments and new possibilities.', color: '#34d399', orbit: 3, phase: 0.1 } },
  { route: 'timeline', label: 'Time Machine',
    nav: { group: 'knowledge', label: 'Time Machine', glyph: '◷', aria: 'Time Machine' },
    mobile: { order: 5, label: 'Timeline', glyph: '◷', aria: 'Time Machine' },
    galaxy: { order: 6, name: 'Time Machine', description: 'Revisit milestones and the story so far.', color: '#9b8cf4', orbit: 3, phase: 2.45 } },
  { route: 'vault', label: 'Legacy Vault',
    nav: { group: 'knowledge', label: 'Legacy Vault', glyph: '▤', aria: 'Legacy Vault' },
    mobile: { order: 11, label: 'Vault', glyph: '▤', aria: 'Legacy Vault' },
    galaxy: { order: 7, name: 'Legacy Vault', description: 'Keep important words and archives safe.', color: '#c77c42', orbit: 3, phase: 4.45 } },

  { route: 'connect', label: 'Agora Connect',
    nav: { group: 'connections', label: 'Agora Connect', glyph: '⌘', aria: 'Agora Connect' },
    mobile: { order: 4, label: 'Connect', glyph: '⌘', aria: 'Agora Connect' }, galaxy: null },

  /* PrinceAI is reachable by route (Toolbox links to it) but has no sidebar,
     bottom-nav or galaxy entry today. Preserved as-is. */
  { route: 'prince-ai', label: 'PrinceAI · SENTINEL', nav: null, mobile: null, galaxy: null },

  { route: 'settings', label: 'Appearance & Settings',
    nav: { group: 'system', label: 'Appearance & Settings', glyph: '⚙', aria: 'Appearance and Settings' },
    mobile: { order: 12, label: 'Settings', glyph: '⚙', aria: 'Appearance and Settings' }, galaxy: null }
]);

export const ROUTE_LABELS = Object.freeze(Object.fromEntries(WORKSPACES.map(w => [w.route, w.label])));

export const isRoute = route => typeof route === 'string' && Object.hasOwn(ROUTE_LABELS, route);

/* Overview planets in galaxy order, in the shape UniverseCanvas expects. */
export const galaxyWorkspaces = (list = WORKSPACES) => [...list]
  .filter(w => w.galaxy)
  .sort((a, b) => a.galaxy.order - b.galaxy.order)
  .map(({ route, galaxy }) => ({
    id: route, name: galaxy.name, description: galaxy.description,
    color: galaxy.color, orbit: galaxy.orbit, phase: galaxy.phase
  }));
