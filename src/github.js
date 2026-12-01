const API = 'https://api.github.com';
const REQUEST_TIMEOUT_MS = 12000;
const PER_PAGE = 100;
const MAX_PAGES = 3;

export class GitHubError extends Error {
  constructor(message, status = 502) { super(message); this.name = 'GitHubError'; this.status = status; }
}

export function asRepository(input) {
  return {
    id: input.id,
    name: input.name,
    fullName: input.full_name,
    description: input.description || '',
    url: input.html_url,
    language: input.language || 'Unknown',
    stars: Number(input.stargazers_count) || 0,
    forks: Number(input.forks_count) || 0,
    openIssues: Number(input.open_issues_count) || 0,
    pushedAt: input.pushed_at,
    createdAt: input.created_at,
    updatedAt: input.updated_at,
    defaultBranch: input.default_branch || 'main',
    private: !!input.private,
    archived: !!input.archived,
    fork: !!input.fork,
    topics: Array.isArray(input.topics) ? input.topics.slice(0, 12) : [],
    homepage: input.homepage || '',
  };
}

export function asEvent(input) {
  const type = input.type;
  const titles = {
    PushEvent: 'Pushed code', CreateEvent: 'Created a branch or repository',
    PullRequestEvent: 'Updated a pull request', IssuesEvent: 'Updated an issue',
    ReleaseEvent: 'Published a release', WatchEvent: 'Starred a repository',
    ForkEvent: 'Forked a repository', PublicEvent: 'Made a repository public',
  };
  if (!titles[type] || !input.repo?.name) return null;
  return {
    id: String(input.id || `${input.repo.name}:${input.created_at}:${type}`),
    kind: type,
    title: titles[type],
    repo: input.repo.name,
    at: input.created_at,
    url: `https://github.com/${input.repo.name}`,
    detail: type === 'PushEvent' && Number.isInteger(input.payload?.size) ? `${input.payload.size} commit(s)` : '',
  };
}

export class GitHubClient {
  constructor(token = '', fetcher = fetch) {
    this.token = token;
    this.fetcher = fetcher;
  }
  async request(path, { optional = false } = {}) {
    try {
      const response = await this.fetcher(`${API}${path}`, {
        headers: {
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'Sentinel-Project-Guardian/1.0',
          ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) {
        if (optional && [403, 404, 409].includes(response.status)) return null;
        if (response.status === 403 || response.status === 429) throw new GitHubError('GitHub rate limit or access restriction. Add GITHUB_TOKEN or retry later.', 503);
        if (response.status === 401) throw new GitHubError('GitHub token rejected. Check GITHUB_TOKEN.', 502);
        if (response.status === 404) throw new GitHubError('GitHub repository or resource not found.', 404);
        throw new GitHubError(`GitHub returned HTTP ${response.status}.`);
      }
      return await response.json();
    } catch (error) {
      if (error instanceof GitHubError) throw error;
      throw new GitHubError(error.name === 'TimeoutError' ? 'GitHub connection timed out.' : 'Unable to reach GitHub right now.');
    }
  }
  async repositories(username) {
    const repos = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const path = this.token
        ? `/user/repos?affiliation=owner&sort=pushed&direction=desc&per_page=${PER_PAGE}&page=${page}`
        : `/users/${encodeURIComponent(username)}/repos?type=owner&sort=pushed&direction=desc&per_page=${PER_PAGE}&page=${page}`;
      const items = await this.request(path);
      if (!Array.isArray(items)) throw new GitHubError('Unexpected response from GitHub.');
      repos.push(...items.filter(repo => repo.owner?.login?.toLowerCase() === username.toLowerCase()).map(asRepository));
      if (items.length < PER_PAGE) break;
    }
    return repos.sort((a, b) => (b.pushedAt || '').localeCompare(a.pushedAt || ''));
  }
  async events(username) {
    const items = await this.request(`/users/${encodeURIComponent(username)}/events/public?per_page=60`, { optional: true });
    return Array.isArray(items) ? items.map(asEvent).filter(Boolean).slice(0, 60) : [];
  }
  async detail(owner, repo) {
    const o = encodeURIComponent(owner), r = encodeURIComponent(repo), path = `/repos/${o}/${r}`;
    const [info, commits, workflows, readme, languages] = await Promise.all([
      this.request(path),
      this.request(`${path}/commits?per_page=8`, { optional: true }).catch(() => null),
      this.request(`${path}/actions/runs?per_page=5`, { optional: true }).catch(() => null),
      this.request(`${path}/readme`, { optional: true }).catch(() => null),
      this.request(`${path}/languages`, { optional: true }).catch(() => null),
    ]);
    const recentCommits = Array.isArray(commits) ? commits.map(c => ({
      sha: c.sha?.slice(0, 10), message: (c.commit?.message || '').split('\n')[0].slice(0, 250),
      author: c.commit?.author?.name || 'Unknown', at: c.commit?.author?.date,
      url: c.html_url,
    })) : [];
    const runs = Array.isArray(workflows?.workflow_runs) ? workflows.workflow_runs.map(w => ({
      id: w.id, name: w.name || 'Workflow', status: w.status, conclusion: w.conclusion,
      at: w.created_at, url: w.html_url,
    })) : [];
    let readmeText = '';
    if (readme?.encoding === 'base64' && typeof readme.content === 'string') {
      try { readmeText = Buffer.from(readme.content.replace(/\s/g, ''), 'base64').toString('utf8').slice(0, 12000); } catch { /* ignore invalid README */ }
    }
    return {
      repository: asRepository(info), commits: recentCommits, workflows: runs,
      readme: readmeText, readmeExists: !!readme, languages: languages && typeof languages === 'object' ? languages : {},
      fetchedAt: new Date().toISOString(),
    };
  }
}
