import { normalizeGitHub, parseRepository } from "./core.js";

const ROOT = "https://api.github.com";

async function github(path) {
  let response;
  try {
    response = await fetch(ROOT + path, {
      headers: { "Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }
    });
  } catch {
    throw new Error("Cannot reach GitHub. Check your connection and try again.");
  }
  if (!response.ok) {
    if (response.status === 404) throw new Error("Repository not found or not public.");
    if (response.status === 403 || response.status === 429) {
      throw new Error("GitHub request limit reached. Try again later. Your saved data is safe.");
    }
    throw new Error("GitHub returned HTTP " + response.status + ".");
  }
  return response.json();
}

// Public-only, no credentials requested or stored. Partial endpoint failures preserve useful metadata.
export async function fetchPublicRepository(input) {
  const fullName = parseRepository(input);
  const base = "/repos/" + fullName;
  const repo = await github(base);
  if (repo.private) throw new Error("CONTINUUM currently supports public repositories only.");
  const branch = encodeURIComponent(repo.default_branch || "main");
  const results = await Promise.allSettled([
    github(base + "/commits?per_page=100"),
    github(base + "/git/trees/" + branch + "?recursive=1"),
    github(base + "/languages")
  ]);
  const commits = results[0].status === "fulfilled" && Array.isArray(results[0].value) ? results[0].value : [];
  const tree = results[1].status === "fulfilled" && Array.isArray(results[1].value.tree) ? results[1].value.tree : [];
  const languages = results[2].status === "fulfilled" ? results[2].value : {};
  const project = normalizeGitHub(repo, commits, tree, languages);
  project.treeTruncated = project.treeTruncated || !!(results[1].status === "fulfilled" && results[1].value.truncated);
  const incomplete = [];
  if (results[0].status !== "fulfilled") incomplete.push("commits");
  if (results[1].status !== "fulfilled") incomplete.push("file tree");
  if (results[2].status !== "fulfilled") incomplete.push("languages");
  return { project, incomplete };
}
