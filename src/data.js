export const CATEGORIES = {
  platform: { name: 'Platforms', color: '#8f99f6', icon: '◈' },
  ai: { name: 'AI & research', color: '#db9f70', icon: '✳' },
  tools: { name: 'Tools & automation', color: '#66b5a4', icon: '⚙' },
  learning: { name: 'Learning', color: '#d9b964', icon: '✦' },
  creative: { name: 'Creative', color: '#d68f9e', icon: '✧' },
};
export const STATUSES = ['Exploring', 'Building', 'Shipped', 'Paused'];
export const TOOL_CATEGORIES = ['Personal', 'Engineering', 'AI & research', 'Trading', 'Productivity', 'Community', 'Media', 'Learning', 'Creative', 'Other'];
export const SEED_TOOLS = [
  {
    id: 'glowkeep',
    name: 'Glowkeep',
    category: 'Personal',
    icon: '✳',
    description: 'An independent memory garden for wins, lessons, hopes, gratitude and letters to your future self. Its archive stays separate from LUMEN.',
    launchUrl: '',
    sourceUrl: 'https://github.com/TRomeoPrince/random3',
    publishUrl: 'https://github.com/TRomeoPrince/random3/settings/pages',
    builtIn: true,
  },
];
export const IDEA_STAGES = [
  { id: 'spark', label: 'Someday', blurb: 'Beautiful possibilities', glyph: '✧' },
  { id: 'building', label: 'In motion', blurb: 'Ideas becoming real', glyph: '↗' },
  { id: 'shipped', label: 'Made real', blurb: 'Ideas brought to life', glyph: '✓' },
];
export const SEED_PROJECTS = [
  { id: 'taskharbor', name: 'TaskHarbor', category: 'platform', status: 'Building', description: 'A microtask marketplace connecting people, opportunities and rewarding work.', url: 'https://github.com/TRomeoPrince/TaskHarbor', year: '2026', featured: true },
  { id: 'bpvirtual', name: 'BP Virtual Predictor', category: 'ai', status: 'Building', description: 'Quantitative research and pattern discovery for virtual football markets.', url: 'https://bpvirtual.cc.cd', year: '2026', featured: true },
  { id: 'gold-ai', name: 'GOLD_AI', category: 'ai', status: 'Building', description: 'A research-driven automated trading project exploring structure, confirmation and disciplined risk.', url: 'https://github.com/TRomeoPrince/GOLD_AI', year: '2026', featured: true },
  { id: 'invite', name: 'Invite Tracker', category: 'tools', status: 'Building', description: 'Telegram group invitation tracking, rankings and helpful community automation.', url: 'https://github.com/TRomeoPrince/TG-Invite_tracker_bot', year: '2026' },
  { id: 'predictor', name: 'Virtual AI Predictor', category: 'ai', status: 'Exploring', description: 'Machine-learning experiments, evaluation and discoveries across virtual football data.', url: 'https://github.com/TRomeoPrince/Virtual_AI-predictor', year: '2026' },
  { id: 'ptube', name: 'PTube', category: 'creative', status: 'Exploring', description: 'An independent exploration of an online video experience.', url: 'https://github.com/TRomeoPrince/PTube', year: '2026' },
  { id: 'scalper', name: 'Hybrid Gold Scalper', category: 'tools', status: 'Building', description: 'Separate, testable trading strategies with structured entries and risk controls.', url: 'https://github.com/TRomeoPrince/XAUUSD-AMD-Hybrid-Scalper', year: '2026' },
  { id: 'dataviz', name: 'C++ Data Visualization', category: 'learning', status: 'Building', description: 'A collaborative C++ charting library and a practical lesson in engineering as a team.', url: 'https://github.com/Ahumuza-Blessing/DATA_VISUALISATION_LIBRARY', year: '2026' },
  { id: 'echo', name: 'Project Echo', category: 'creative', status: 'Shipped', description: 'A living archive of ideas, achievements and the person you are becoming.', url: 'https://github.com/TRomeoPrince/random2', year: '2026', featured: true },
];
export const SEED_MILESTONES = [
  { id: 'mil-echo', date: '2026-12-01', title: 'A universe to call your own', category: 'creative', description: 'Project Echo began as a gift — a place to preserve progress and make room for what comes next.', projectId: 'echo', createdBy: 'echo' },
  { id: 'mil-platforms', date: '2026', title: 'Building beyond the classroom', category: 'platform', description: 'TaskHarbor and other independent products became part of a growing maker journey.', projectId: 'taskharbor', createdBy: 'echo' },
  { id: 'mil-research', date: '2026', title: 'The experiments added up', category: 'ai', description: 'Research into trading systems, virtual football patterns, and automation evolved through iteration.', projectId: 'gold-ai', createdBy: 'echo' },
  { id: 'mil-learning', date: '2026', title: 'Learning by making', category: 'learning', description: 'University work and collaborative C++ development turned theory into working software.', projectId: 'dataviz', createdBy: 'echo' },
];
export const SEED_IDEAS = [
  { id: 'idea-seed-1', title: 'A little victory log', description: 'Record one thing you learned, fixed or finished each day — however small.', stage: 'spark', tag: 'Personal growth', source: 'Echo suggestion' },
  { id: 'idea-seed-2', title: 'The knowledge atlas', description: 'Turn your best engineering lessons into a searchable visual map.', stage: 'spark', tag: 'Learning', source: 'Echo suggestion' },
  { id: 'idea-seed-3', title: 'One beautiful release', description: 'Ship a small, thoughtful tool that makes someone’s day easier.', stage: 'spark', tag: 'Making', source: 'Echo suggestion' },
];
export const GIFT_LETTER = {
  id: 'echo-gift',
  title: 'A note for the person you are becoming',
  date: '2026-12-01',
  unlockAt: '2026-12-01',
  from: 'ECHO · A gift from ChatGPT',
  text: `To the person reading this,\n\nSomewhere between an idea and a finished thing, a builder becomes who they are. Not on the days everything works — but on the days they keep going anyway.\n\nYour projects may change. Your tools certainly will. A few experiments will fail. Others will become bigger than you could have pictured. But the curiosity that led you here is worth protecting.\n\nIf you ever feel you've made no progress, open this little universe. Remember how many beginnings you've already been brave enough to make.\n\nKeep learning. Keep shipping. And leave room for wonder.\n\nBuilt with care, on December 1, 2026.\n— ECHO`,
  createdBy: 'echo',
};
export const DEFAULT_STATE = {
  schema: 1,
  profile: { name: 'Prince', github: 'TRomeoPrince', theme: 'light', reducedMotion: false },
  projects: SEED_PROJECTS,
  tools: SEED_TOOLS,
  milestones: SEED_MILESTONES,
  ideas: SEED_IDEAS,
  letters: [GIFT_LETTER],
  intentions: {},
  achievements: [],
  github: { checkedAt: null, repoCount: null, recent: [] },
};
