// The deterministic, dependency-free project-memory engine.
// No AI API, secret, or server is required. GitHub facts remain separate from personal notes.
export const ARCHIVE_VERSION = 1;
const MAX_TEXT = 12000;

export function parseRepository(input) {
  const value = String(input || "").trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
    .replace(/^github\.com\//i, "")
    .replace(/\.git$/i, "")
    .replace(/\/+$/, "");
  const parts = value.split("/");
  if (parts.length !== 2 || !parts.every(part => /^[A-Za-z0-9_.-]+$/.test(part)) ||
      parts.some(part => part === "." || part === "..") ||
      parts[0].length > 39 || parts[1].length > 100) {
    throw new Error("Use a public GitHub repository URL or owner/repository.");
  }
  return parts.join("/");
}

export function projectId(name) {
  return String(name).toLowerCase();
}

export function text(value, max = MAX_TEXT) {
  return String(value == null ? "" : value).slice(0, max);
}

export function dateOf(iso, fallback = "Unknown") {
  const date = new Date(iso || "");
  return Number.isNaN(date.getTime())
    ? fallback
    : date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export function relativeDate(iso) {
  const time = new Date(iso || "").getTime();
  if (!Number.isFinite(time)) return "Unknown";
  const days = Math.max(0, Math.floor((Date.now() - time) / 86400000));
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return days + "d ago";
  if (days < 365) return Math.floor(days / 30) + "mo ago";
  return dateOf(iso);
}

export function compactNumber(value) {
  const num = Number(value) || 0;
  return new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(num);
}

export function cleanCommit(commit) {
  return {
    sha: text(commit.sha, 40),
    message: text(String(commit.commit?.message || commit.message || "").split("\n")[0], 240),
    date: text(commit.commit?.author?.date || commit.date || "", 40),
    author: text(commit.author?.login || commit.commit?.author?.name || commit.author || "Unknown", 80),
    url: text(commit.html_url || commit.url || "", 300)
  };
}

export function normalizeGitHub(repo, commits = [], tree = [], languages = {}) {
  const fullName = parseRepository(repo.full_name);
  return {
    id: projectId(fullName),
    fullName,
    name: text(repo.name, 100),
    description: text(repo.description || "", 500),
    url: "https://github.com/" + fullName,
    branch: text(repo.default_branch || "main", 100),
    language: text(repo.language || "", 50),
    languages: Object.fromEntries(Object.entries(languages).slice(0, 30).map(([key, value]) => [text(key, 60), Math.max(0, Number(value) || 0)])),
    stars: Number(repo.stargazers_count) || 0,
    forks: Number(repo.forks_count) || 0,
    openIssues: Number(repo.open_issues_count) || 0,
    archived: !!repo.archived,
    createdAt: text(repo.created_at || "", 40),
    pushedAt: text(repo.pushed_at || "", 40),
    syncedAt: new Date().toISOString(),
    commits: commits.slice(0, 100).map(cleanCommit),
    files: tree.filter(item => item.type === "blob").slice(0, 5000).map(item => ({
      path: text(item.path, 500),
      size: Math.max(0, Number(item.size) || 0)
    })),
    treeTruncated: tree.length >= 5000,
    notes: { vision: "", decisions: "", next: "", risks: "" },
    capsules: [],
    demo: false
  };
}

export function analyzeProject(project) {
  const paths = (project.files || []).map(file => String(file.path).toLowerCase());
  const has = predicate => paths.some(predicate);
  const exact = names => has(path => names.includes(path.split("/").pop()));
  const checks = [
    { id: "readme", name: "Project introduction", detail: "README present", ok: exact(["readme.md", "readme.rst", "readme.txt"]), weight: 22 },
    { id: "tests", name: "Automated tests", detail: "Test files or a tests directory", ok: has(path => /(^|\/)(tests?|__tests__|specs?)(\/|$)/.test(path) || /\.(test|spec)\.[a-z0-9]+$/.test(path)), weight: 23 },
    { id: "ci", name: "Continuous integration", detail: "GitHub Actions workflow detected", ok: has(path => path.startsWith(".github/workflows/") && /\.ya?ml$/.test(path)), weight: 20 },
    { id: "license", name: "Licensing", detail: "License file present", ok: exact(["license", "license.md", "license.txt", "copying"]), weight: 15 },
    { id: "changelog", name: "Change documentation", detail: "Changelog or history file", ok: exact(["changelog.md", "changes.md", "history.md", "handover.md", "project_handover.md"]), weight: 12 },
    { id: "config", name: "Configuration guidance", detail: "Environment example or configuration guide", ok: exact([".env.example", ".env.sample", "configuration.md", "config.example.json"]), weight: 8 }
  ];
  return {
    checks,
    score: paths.length ? checks.reduce((sum, item) => sum + (item.ok ? item.weight : 0), 0) : null,
    files: paths.length,
    folders: new Set(paths.flatMap(path => path.split("/").slice(0, -1))).size,
    detected: checks.filter(check => check.ok).length
  };
}

export function languageBreakdown(project) {
  const entries = Object.entries(project.languages || {}).filter(([, size]) => Number(size) > 0).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((sum, [, size]) => sum + Number(size), 0);
  return entries.map(([name, size]) => ({ name, percentage: total ? Math.round(Number(size) / total * 100) : 0, size }));
}

export function activityDays(projects, days = 84) {
  const commits = projects.flatMap(project => project.commits || []);
  const counts = new Map();
  for (const commit of commits) {
    const date = new Date(commit.date || "");
    if (Number.isNaN(date.getTime())) continue;
    const key = date.toISOString().slice(0, 10);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const result = [];
  for (let index = days - 1; index >= 0; index--) {
    const day = new Date();
    day.setUTCHours(12, 0, 0, 0);
    day.setUTCDate(day.getUTCDate() - index);
    const key = day.toISOString().slice(0, 10);
    result.push({ date: key, count: counts.get(key) || 0 });
  }
  return result;
}

export function folderOverview(project) {
  const groups = new Map();
  for (const file of project.files || []) {
    const path = file.path || "";
    const group = path.includes("/") ? path.split("/")[0] + "/" : "(root)";
    groups.set(group, (groups.get(group) || 0) + 1);
  }
  return [...groups].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function createCapsule(project, title, message) {
  const evaluation = analyzeProject(project);
  return {
    id: "capsule-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8),
    title: text(title.trim() || "A moment worth remembering", 100),
    message: text(message, 4000),
    createdAt: new Date().toISOString(),
    commit: project.commits?.[0]?.sha || "",
    branch: project.branch,
    metrics: {
      trackedCommits: project.commits?.length || 0,
      observedFiles: project.files?.length || 0,
      continuityScore: evaluation.score
    },
    snapshot: {
      syncedAt: text(project.syncedAt || "", 40),
      branch: text(project.branch || "", 100),
      language: text(project.language || "", 50),
      stars: Math.max(0, Number(project.stars) || 0),
      forks: Math.max(0, Number(project.forks) || 0),
      openIssues: Math.max(0, Number(project.openIssues) || 0),
      archived: !!project.archived,
      trackedCommits: project.commits?.length || 0,
      observedFiles: project.files?.length || 0,
      continuityScore: evaluation.score
    },
    notes: { ...project.notes }
  };
}

export function workspaceStats(projects) {
  const active = projects.filter(project => !project.demo);
  return {
    total: active.length,
    commits: active.reduce((sum, project) => sum + (project.commits?.length || 0), 0),
    capsules: active.reduce((sum, project) => sum + (project.capsules?.length || 0), 0),
    files: active.reduce((sum, project) => sum + (project.files?.length || 0), 0)
  };
}

function section(label, content) {
  return "## " + label + "\n\n" + (content || "_Not documented yet._") + "\n\n";
}

export function makeHandover(project) {
  if (!project) return "";
  const evaluation = analyzeProject(project);
  const notes = project.notes || {};
  const commits = (project.commits || []).slice(0, 50);
  const folders = folderOverview(project);
  const checkLines = evaluation.checks.map(item => "- " + (item.ok ? "[x] " : "[ ] ") + item.name + " — " + item.detail).join("\n");
  let output = "# CONTINUUM / Project Handover\n\n";
  output += "> Portable, human-readable project memory. Generated " + new Date().toISOString() + ".\n";
  output += "> Source: " + (project.demo ? "clearly marked demonstration data" : "public GitHub metadata and locally maintained notes") + ". Validate details against the repository before making production changes.\n\n";
  output += "## Identity\n\n";
  output += "- **Repository:** " + project.fullName + "\n";
  output += "- **URL:** " + (project.url || "Demo only") + "\n";
  output += "- **Description:** " + (project.description || "Not provided") + "\n";
  output += "- **Default branch:** " + (project.branch || "Unknown") + "\n";
  output += "- **Last GitHub sync:** " + (project.syncedAt || "Never") + "\n";
  output += "- **Latest observed commit:** " + (commits[0]?.sha || "None in fetched history") + "\n";
  output += "- **Files observed:** " + (project.files?.length || 0) + (project.treeTruncated ? " (partial tree)" : "") + "\n";
  output += "- **Recent commits fetched:** " + commits.length + " (not necessarily complete history)\n";
  output += "- **Continuity checks:** " + (evaluation.score == null ? "not evaluated" : evaluation.score + "/100 (heuristic, not a quality guarantee)") + "\n\n";
  output += section("Project purpose and vision", text(notes.vision));
  output += section("Important decisions and context", text(notes.decisions));
  output += section("Next actions and unfinished work", text(notes.next));
  output += section("Known risks and blockers", text(notes.risks));
  output += section("Architecture: top-level areas", folders.length ? folders.slice(0, 35).map(item => "- " + item.name + " — " + item.count + " files").join("\n") : "_No file-tree data available._");
  output += section("Languages", languageBreakdown(project).length ? languageBreakdown(project).map(item => "- " + item.name + ": approximately " + item.percentage + "% of reported language bytes").join("\n") : "_Not available._");
  output += section("Repository signals", checkLines);
  output += section("Recent development activity", commits.length ? commits.map(commit => "- " + (commit.date?.slice(0, 10) || "Unknown date") + " · " + commit.sha.slice(0, 8) + " · " + commit.message + " (" + commit.author + ")").join("\n") : "_No recent commits fetched._");
  output += section("Time capsules", (project.capsules || []).length ? project.capsules.slice(0, 30).map(c => "- **" + dateOf(c.createdAt) + " — " + c.title + ":** " + (c.message || "No reflection") + " (commit " + (c.commit?.slice(0, 8) || "unknown") + ")").join("\n") : "_No milestones frozen yet._");
  output += "## Instructions for the next developer or AI\n\n";
  output += "1. Read the project purpose, decisions, next actions and risks before proposing changes.\n";
  output += "2. Inspect the actual source, recent diff, tests, deployment and environment; this handover is a guide, not a substitute for verification.\n";
  output += "3. Preserve user data and secrets. Do not assume the captured repository state reflects production.\n";
  output += "4. When changes are made, update this document and the project notes. Record why, not only what.\n";
  output += "5. Check the GitHub history beyond the fetched recent commits when historical certainty matters.\n\n";
  output += "---\n\nCONTINUUM · Your work has a history. Give it a future.\n";
  return output;
}

function cleanNotes(input) {
  const notes = input && typeof input === "object" ? input : {};
  return {
    vision: text(notes.vision),
    decisions: text(notes.decisions),
    next: text(notes.next),
    risks: text(notes.risks)
  };
}

function safeProject(item) {
  if (!item || typeof item !== "object") return null;
  const demo = item.demo === true && item.id === "demo/continuum";
  let fullName;
  try { fullName = demo ? "demo/continuum" : parseRepository(item.fullName); } catch { return null; }
  const name = text(item.name || fullName.split("/")[1], 100);
  const commits = Array.isArray(item.commits) ? item.commits.slice(0, 100).map(cleanCommit) : [];
  const files = Array.isArray(item.files) ? item.files.slice(0, 5000).filter(f => f && typeof f.path === "string").map(f => ({ path: text(f.path, 500), size: Math.max(0, Number(f.size) || 0) })) : [];
  const capsules = Array.isArray(item.capsules) ? item.capsules.slice(0, 200).filter(c => c && typeof c === "object").map(c => ({
    id: text(c.id, 100), title: text(c.title, 100), message: text(c.message, 4000),
    createdAt: text(c.createdAt, 40), commit: text(c.commit, 40),
    branch: text(c.branch, 100), metrics: c.metrics && typeof c.metrics === "object" ? {
      trackedCommits: Number(c.metrics.trackedCommits) || 0,
      observedFiles: Number(c.metrics.observedFiles) || 0,
      continuityScore: Number.isFinite(c.metrics.continuityScore) ? c.metrics.continuityScore : null
    } : {},
    snapshot: c.snapshot && typeof c.snapshot === "object" ? {
      syncedAt: text(c.snapshot.syncedAt, 40),
      branch: text(c.snapshot.branch, 100),
      language: text(c.snapshot.language, 50),
      stars: Math.max(0, Number(c.snapshot.stars) || 0),
      forks: Math.max(0, Number(c.snapshot.forks) || 0),
      openIssues: Math.max(0, Number(c.snapshot.openIssues) || 0),
      archived: !!c.snapshot.archived,
      trackedCommits: Math.max(0, Number(c.snapshot.trackedCommits) || 0),
      observedFiles: Math.max(0, Number(c.snapshot.observedFiles) || 0),
      continuityScore: Number.isFinite(c.snapshot.continuityScore) ? c.snapshot.continuityScore : null
    } : null,
    notes: cleanNotes(c.notes)
  })) : [];
  const languages = item.languages && typeof item.languages === "object" && !Array.isArray(item.languages)
    ? Object.fromEntries(Object.entries(item.languages).slice(0, 30).map(([k, v]) => [text(k, 60), Math.max(0, Number(v) || 0)]))
    : {};
  return {
    id: projectId(fullName), fullName, name,
    description: text(item.description, 500),
    url: demo ? "" : "https://github.com/" + fullName,
    branch: text(item.branch || "main", 100),
    language: text(item.language, 50), languages,
    stars: Number(item.stars) || 0, forks: Number(item.forks) || 0,
    openIssues: Number(item.openIssues) || 0, archived: !!item.archived,
    createdAt: text(item.createdAt, 40), pushedAt: text(item.pushedAt, 40),
    syncedAt: text(item.syncedAt, 40), commits, files,
    treeTruncated: !!item.treeTruncated,
    notes: cleanNotes(item.notes), capsules, demo
  };
}

export function createArchive(state) {
  return JSON.stringify({
    format: "continuum-workspace",
    version: ARCHIVE_VERSION,
    exportedAt: new Date().toISOString(),
    projects: state.projects || []
  }, null, 2);
}

export function importArchive(raw) {
  let parsed;
  try { parsed = JSON.parse(raw); } catch { throw new Error("That file is not valid JSON."); }
  if (parsed?.format !== "continuum-workspace" || parsed?.version !== ARCHIVE_VERSION || !Array.isArray(parsed.projects)) {
    throw new Error("This is not a supported CONTINUUM archive.");
  }
  if (parsed.projects.length > 200) throw new Error("Archive exceeds the 200-project safety limit.");
  const projects = parsed.projects.map(safeProject).filter(Boolean);
  if (projects.length !== parsed.projects.length) throw new Error("Archive contains invalid repository records.");
  const unique = new Set(projects.map(p => p.id));
  if (unique.size !== projects.length) throw new Error("Archive contains duplicate repositories.");
  return projects;
}
