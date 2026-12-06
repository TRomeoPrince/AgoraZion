const API = "https://api.github.com";
const $ = id => document.getElementById(id);
const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[c]);
let repository = "";

function parseRepository(input) {
  const value = String(input || "").trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
    .replace(/^github\.com\//i, "").replace(/\.git$/i, "").replace(/\/+$/, "");
  const parts = value.split("/");
  if (parts.length !== 2 || !parts.every(part => /^[A-Za-z0-9_.-]+$/.test(part)) ||
      parts.some(part => part === "." || part === "..") || parts[0].length > 39 || parts[1].length > 100) {
    throw new Error("Enter a GitHub repository as owner/repository or a github.com URL.");
  }
  return parts.join("/");
}
async function api(path) {
  let response;
  try {
    response = await fetch(API + path, { headers: { Accept: "application/vnd.github+json" } });
  } catch {
    throw new Error("GitHub could not be reached. Check your connection and try again.");
  }
  if (response.status === 404) throw new Error("Repository or comparison ref not found. Check the spelling and public visibility.");
  if (response.status === 403 || response.status === 429) throw new Error("GitHub's unauthenticated request limit was reached. Wait before trying again.");
  if (!response.ok) throw new Error("GitHub returned HTTP " + response.status + ".");
  return response.json();
}
function safeLink(url) {
  return typeof url === "string" && /^https:\/\/github\.com\//i.test(url) ? url : "";
}
function link(url, label) {
  const href = safeLink(url);
  return href ? '<a href="' + escapeHTML(href) + '" target="_blank" rel="noopener noreferrer">' + escapeHTML(label) + ' ↗</a>' : "";
}
function empty(message) {
  return '<div class="intel-empty">' + escapeHTML(message) + '</div>';
}
function renderItems(target, items, kind) {
  if (!Array.isArray(items) || !items.length) {
    $(target).innerHTML = empty(kind === "branch" ? "No branches were returned." : kind === "pull" ? "No open pull requests." : "No open issues.");
    return;
  }
  $(target).innerHTML = items.map(item => {
    if (kind === "branch") {
      return '<article class="intel-item"><div class="intel-item-main"><strong>' + escapeHTML(item.name) + '</strong><small>' +
        (item.protected ? "Protected branch" : "Branch") + '</small></div><code>' + escapeHTML(String(item.commit?.sha || "").slice(0, 8)) + '</code></article>';
    }
    const number = "#" + item.number;
    const meta = kind === "pull" ? "Opened by " + (item.user?.login || "unknown") : "Opened by " + (item.user?.login || "unknown");
    return '<article class="intel-item"><div class="intel-item-main"><strong>' + link(item.html_url, number + " · " + (item.title || "Untitled")) +
      '</strong><small>' + escapeHTML(meta) + ' · ' + escapeHTML(new Date(item.created_at).toLocaleDateString()) + '</small></div>' +
      '<span class="intel-pill">' + escapeHTML(kind === "pull" ? (item.draft ? "Draft" : "Open") : (item.labels?.[0]?.name || "Open")) + '</span></article>';
  }).join("");
}
function setStatus(message, error = false) {
  $("intelStatus").textContent = message;
  $("intelStatus").classList.toggle("is-error", error);
}
async function inspect(input) {
  repository = parseRepository(input);
  const base = "/repos/" + repository;
  setStatus("Reading repository metadata, branches, pull requests and issues…");
  $("intelResults").hidden = true;
  const [meta, branches, pulls, issues] = await Promise.all([
    api(base),
    api(base + "/branches?per_page=100").catch(() => null),
    api(base + "/pulls?state=open&sort=updated&direction=desc&per_page=8").catch(() => null),
    api(base + "/issues?state=open&sort=updated&direction=desc&per_page=8").catch(() => null)
  ]);
  if (meta.private) throw new Error("CONTINUUM Project Intelligence currently supports public repositories only.");
  $("repoTitle").textContent = meta.full_name;
  $("repoMeta").textContent = (meta.description || "No repository description") + " · Default branch: " + (meta.default_branch || "unknown") +
    " · Updated " + new Date(meta.updated_at).toLocaleDateString();
  $("repoLink").href = "https://github.com/" + repository;
  renderItems("branchList", branches, "branch");
  renderItems("prList", pulls, "pull");
  renderItems("issueList", Array.isArray(issues) ? issues.filter(item => !item.pull_request) : issues, "issue");
  $("baseRef").value = meta.default_branch || "main";
  $("headRef").value = "";
  $("compareResult").innerHTML = "";
  $("intelResults").hidden = false;
  const partial = [branches, pulls, issues].filter(value => value === null).length;
  setStatus(partial ? "Repository loaded with " + partial + " partial section(s). GitHub may have rate-limited an endpoint." : "Live public GitHub data loaded for " + repository + ".");
}
function renderCompare(result) {
  const files = result.files || [];
  const stats = [
    ["Commits", result.total_commits ?? "—"],
    ["Files changed", result.files?.length ?? "—"],
    ["Additions", "+" + (result.files || []).reduce((sum, file) => sum + (file.additions || 0), 0)],
    ["Deletions", "−" + (result.files || []).reduce((sum, file) => sum + (file.deletions || 0), 0)]
  ];
  $("compareResult").innerHTML = '<div class="compare-stats">' + stats.map(([label, value]) =>
    '<div><small>' + escapeHTML(label) + '</small><strong>' + escapeHTML(value) + '</strong></div>').join("") + '</div>' +
    (result.status ? '<p class="compare-state">GitHub comparison status: <strong>' + escapeHTML(result.status) + '</strong>' +
      (result.ahead_by != null ? ' · ' + result.ahead_by + ' commits ahead' : "") +
      (result.behind_by != null ? ' · ' + result.behind_by + ' behind' : "") + '</p>' : "") +
    '<div class="compare-files">' + (files.length ? files.map(file =>
      '<div class="compare-file"><span>' + escapeHTML(file.filename) + '<small>' + escapeHTML(file.status || "changed") + '</small></span>' +
      '<span class="diff-add">+' + (file.additions || 0) + '</span><span class="diff-del">−' + (file.deletions || 0) + '</span></div>'
    ).join("") : empty("GitHub did not return a per-file summary for this comparison.")) + '</div>' +
    (result.html_url ? link(result.html_url, "Open full comparison on GitHub") : "");
}
$("repoForm").addEventListener("submit", async event => {
  event.preventDefault();
  try { await inspect($("repoInput").value); }
  catch (error) { setStatus(error.message || "Could not inspect this repository.", true); }
});
$("compareForm").addEventListener("submit", async event => {
  event.preventDefault();
  if (!repository) return;
  const base = $("baseRef").value.trim();
  const head = $("headRef").value.trim();
  if (!base || !head) return;
  $("compareResult").textContent = "Comparing revisions…";
  try {
    const result = await api("/repos/" + repository + "/compare/" + encodeURIComponent(base) + "..." + encodeURIComponent(head));
    renderCompare(result);
  } catch (error) {
    $("compareResult").innerHTML = '<p class="intel-error">' + escapeHTML(error.message || "Comparison failed.") + '</p>';
  }
});
const storedTheme = (() => { try { return localStorage.getItem("continuum.theme.v1"); } catch { return null; } })();
document.documentElement.dataset.theme = storedTheme === "dark" ? "dark" : "light";
$("themeButton").textContent = document.documentElement.dataset.theme === "light" ? "☾" : "☀";
$("intelMenuButton").addEventListener("click", () => document.body.classList.add("menu-open"));
$("intelSidebarBackdrop").addEventListener("click", () => document.body.classList.remove("menu-open"));
document.addEventListener("keydown", event => { if (event.key === "Escape") document.body.classList.remove("menu-open"); });
$("themeButton").addEventListener("click", () => {
  const theme = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = theme;
  $("themeButton").textContent = theme === "light" ? "☾" : "☀";
  try { localStorage.setItem("continuum.theme.v1", theme); } catch { /* appearance remains active for this page */ }
});
$("todayLabel").textContent = new Date().toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }).toUpperCase();
try { inspect($("repoInput").value).catch(error => setStatus(error.message || "Could not inspect the default repository.", true)); }
catch (error) { setStatus(error.message, true); }
