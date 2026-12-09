function daysAgo(days) {
  return new Date(Date.now() - days * 86400000).toISOString();
}

export function demoProject() {
  const items = [
    [1, "feat: introduce portable AI handover generator"],
    [3, "feat: capture milestone snapshots in time capsule"],
    [5, "test: verify repository parser and archive validation"],
    [8, "feat: add architecture explorer and repository signals"],
    [11, "feat: build commit timeline and activity overview"],
    [15, "docs: describe local-first privacy guarantees"],
    [18, "style: refine navigation and design system"],
    [23, "chore: initialize the living project memory"]
  ];
  const paths = [
    "README.md", "LICENSE", "CHANGELOG.md", ".env.example", ".github/workflows/ci.yml",
    "index.html", "src/app.js", "src/core.js", "src/github.js", "src/storage.js",
    "src/demo.js", "src/styles.css", "tests/core.test.js", "server.js", "docs/ARCHITECTURE.md"
  ];
  return {
    id: "demo/continuum", fullName: "demo/continuum",
    name: "CONTINUUM", description: "A demonstration project that remembers why software was built, not just what changed.",
    url: "", branch: "main", language: "JavaScript",
    languages: { JavaScript: 72618, CSS: 38144, HTML: 9152 },
    stars: 0, forks: 0, openIssues: 2, archived: false,
    createdAt: daysAgo(24), pushedAt: daysAgo(1), syncedAt: daysAgo(1),
    commits: items.map(([days, message], index) => ({
      sha: String(index + 1).repeat(40).slice(0, 40),
      message, date: daysAgo(days), author: "CONTINUUM demo", url: ""
    })),
    files: paths.map((path, index) => ({ path, size: (index + 1) * 625 })),
    treeTruncated: false, demo: true,
    notes: {
      vision: "Make project history portable between developers, AI assistants and tools. Preserve the why alongside the code.",
      decisions: "Keep the core local-first. Use GitHub public APIs for factual metadata and explicit user-authored notes for context.",
      next: "Connect a real repository. Review its architecture. Capture a milestone and export an AI handover.",
      risks: "Public GitHub APIs are rate-limited. A recent commit sample is not the complete development history."
    },
    capsules: [{
      id: "demo-capsule", title: "The first promise", createdAt: daysAgo(23),
      message: "Great projects deserve continuity. This is sample data: your real memories will be saved locally in this browser.",
      commit: "88888888", branch: "main",
      metrics: { trackedCommits: 1, observedFiles: 2, continuityScore: 0 },
      notes: { vision: "Build something that lasts.", decisions: "", next: "", risks: "" }
    }]
  };
}

export function initialState() {
  return {
    version: 1, theme: "light", selectedId: "demo/continuum",
    projects: [demoProject()]
  };
}
