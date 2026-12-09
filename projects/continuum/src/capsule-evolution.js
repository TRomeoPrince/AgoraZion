const KEY = "continuum.workspace.v1";
const SELECTED_KEY = "continuum.selected.v1";
const $ = id => document.getElementById(id);
const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[char]);
const readArchive = () => {
  const raw = localStorage.getItem(KEY);
  if (!raw) throw new Error("No saved CONTINUUM workspace was found in this browser.");
  const archive = JSON.parse(raw);
  if (archive?.format !== "continuum-workspace" || !Array.isArray(archive.projects)) {
    throw new Error("The saved workspace is not a supported CONTINUUM archive.");
  }
  return archive;
};
const selectedProject = archive => {
  const id = localStorage.getItem(SELECTED_KEY);
  return archive.projects.find(project => project.id === id) || null;
};
const dateLabel = value => {
  const date = new Date(value || "");
  return Number.isNaN(date.getTime()) ? "Date unavailable" :
    date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
};
const dateOnly = value => {
  const date = new Date(value || "");
  return Number.isNaN(date.getTime()) ? "Date unavailable" :
    date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
};
function snapshotOf(capsule) {
  const snapshot = capsule.snapshot || {};
  return {
    branch: snapshot.branch || capsule.branch || "Unknown",
    language: snapshot.language || "Unknown",
    stars: Number.isFinite(snapshot.stars) ? snapshot.stars : null,
    forks: Number.isFinite(snapshot.forks) ? snapshot.forks : null,
    openIssues: Number.isFinite(snapshot.openIssues) ? snapshot.openIssues : null,
    archived: typeof snapshot.archived === "boolean" ? snapshot.archived : null,
    trackedCommits: Number.isFinite(snapshot.trackedCommits) ? snapshot.trackedCommits :
      Number.isFinite(capsule.metrics?.trackedCommits) ? capsule.metrics.trackedCommits : null,
    observedFiles: Number.isFinite(snapshot.observedFiles) ? snapshot.observedFiles :
      Number.isFinite(capsule.metrics?.observedFiles) ? capsule.metrics.observedFiles : null,
    continuityScore: Number.isFinite(snapshot.continuityScore) ? snapshot.continuityScore :
      Number.isFinite(capsule.metrics?.continuityScore) ? capsule.metrics.continuityScore : null,
    syncedAt: snapshot.syncedAt || ""
  };
}
function renderComparison() {
  const archive = readArchive();
  const project = selectedProject(archive);
  const output = $("capsuleCompareOutput");
  if (!project) { output.textContent = "Select a connected project to compare its saved moments."; return; }
  const capsules = [...(project.capsules || [])].sort((a,b) => new Date(a.createdAt) - new Date(b.createdAt));
  const older = capsules.find(item => item.id === $("capsuleOlder")?.value);
  const newer = capsules.find(item => item.id === $("capsuleNewer")?.value);
  if (!older || !newer || older.id === newer.id) {
    output.textContent = "Choose two different capsules to see what changed.";
    return;
  }
  const a = snapshotOf(older), b = snapshotOf(newer);
  const metrics = [
    ["Observed files", a.observedFiles, b.observedFiles],
    ["Recent commits in snapshot", a.trackedCommits, b.trackedCommits],
    ["GitHub stars", a.stars, b.stars],
    ["GitHub forks", a.forks, b.forks],
    ["Open issues", a.openIssues, b.openIssues],
    ["Continuity signals", a.continuityScore == null ? "—" : a.continuityScore + "/100",
      b.continuityScore == null ? "—" : b.continuityScore + "/100"]
  ];
  const changedNotes = ["vision","decisions","next","risks"].filter(key =>
    (older.notes?.[key] || "") !== (newer.notes?.[key] || ""));
  output.innerHTML =
    '<div class="capsule-compare-head"><div><small>EARLIER MOMENT</small><strong>' + escapeHTML(older.title) +
    '</strong><span>' + escapeHTML(dateLabel(older.createdAt)) + '</span></div><span class="capsule-compare-arrow">→</span><div><small>LATER MOMENT</small><strong>' +
    escapeHTML(newer.title) + '</strong><span>' + escapeHTML(dateLabel(newer.createdAt)) + '</span></div></div>' +
    '<div class="capsule-delta-grid">' + metrics.map(([label, before, after]) => {
      const numeric = typeof before === "number" && typeof after === "number";
      const delta = numeric ? after - before : null;
      const shown = after == null ? "Not captured" : after;
      return '<div class="capsule-delta"><small>' + escapeHTML(label) + '</small><strong>' +
        escapeHTML(shown) + '</strong><span>' + (numeric ? (delta > 0 ? "+" : "") + delta + " since earlier" :
          "Not captured in both snapshots") + '</span></div>';
    }).join("") + '</div>' +
    '<p class="capsule-note-diff"><strong>Personal memory:</strong> ' +
    (changedNotes.length ? escapeHTML(changedNotes.join(", ")) + " changed between these moments." :
      "No differences in the four saved project-note sections.") +
    '</p><p class="capsule-compare-footnote">These are snapshots of the information CONTINUUM had at each save. GitHub metrics are not reconstructed historical facts; older capsules created before version 1.2 may have incomplete snapshot data.</p>';
}
function mountEvolution() {
  if (location.hash !== "#vault") return;
  const main = $("main");
  const section = main?.querySelector(".vault-section");
  if (!section) return;
  const archive = readArchive();
  const project = selectedProject(archive);
  if (!project) return;
  const capsules = [...(project.capsules || [])].sort((a,b) => new Date(a.createdAt) - new Date(b.createdAt));
  [...section.querySelectorAll(".capsule-card")].forEach((card, index) => {
    if (card.querySelector("[data-capsule-restore]")) return;
    const capsule = [...capsules].reverse()[index];
    if (!capsule) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "capsule-restore-button";
    button.dataset.capsuleRestore = capsule.id;
    button.textContent = "Restore saved notes";
    card.append(button);
  });
  if ($("capsuleEvolution")) return;
  const panel = document.createElement("section");
  panel.id = "capsuleEvolution";
  panel.className = "panel capsule-evolution";
  const options = capsules.map(item => '<option value="' + escapeHTML(item.id) + '">' +
    escapeHTML(item.title + " · " + dateLabel(item.createdAt)) + '</option>').join("");
  const older = capsules[0]?.id || "";
  const newer = capsules[capsules.length - 1]?.id || "";
  panel.innerHTML =
    '<div class="panel-top"><div><span class="micro-label">PROJECT HISTORY / SNAPSHOT COMPARISON</span><h2>See how the project evolved.</h2></div><span class="panel-icon">↗</span></div>' +
    '<p class="panel-description">Compare two preserved moments to review changes in observed repository metrics and the personal context you recorded.</p>' +
    (capsules.length < 2 ? '<div class="capsule-evolution-empty">Create at least two time capsules to compare project evolution.</div>' :
    '<div class="capsule-compare-controls"><label>Earlier capsule<select id="capsuleOlder">' + options + '</select></label>' +
    '<label>Later capsule<select id="capsuleNewer">' + options + '</select></label></div>' +
    '<div id="capsuleCompareOutput" class="capsule-compare-output" aria-live="polite"></div>') +
    '<p class="capsule-restore-note">Restoring changes only your four personal note sections. It never rolls back GitHub code, branches, commits or repository settings. A safety capsule is created first.</p>';
  section.parentNode.insertBefore(panel, section);
  if (capsules.length >= 2) {
    $("capsuleOlder").value = older;
    $("capsuleNewer").value = newer;
    renderComparison();
  }
}
document.addEventListener("change", event => {
  if (event.target.id === "capsuleOlder" || event.target.id === "capsuleNewer") {
    try { renderComparison(); } catch (error) { $("capsuleCompareOutput").textContent = error.message; }
  }
});
document.addEventListener("click", event => {
  const button = event.target.closest("[data-capsule-restore]");
  if (!button) return;
  const capsuleId = button.dataset.capsuleRestore;
  try {
    const archive = readArchive();
    const project = selectedProject(archive);
    const capsule = project?.capsules?.find(item => item.id === capsuleId);
    if (!project || !capsule) throw new Error("That time capsule could not be found.");
    const confirmed = window.confirm(
      'Restore the personal notes from "' + capsule.title + '"? Your current notes will first be preserved in a new safety capsule. GitHub code and repository state will not change.'
    );
    if (!confirmed) return;
    const currentNotes = {
      vision: $("note-vision")?.value ?? project.notes?.vision ?? "",
      decisions: $("note-decisions")?.value ?? project.notes?.decisions ?? "",
      next: $("note-next")?.value ?? project.notes?.next ?? "",
      risks: $("note-risks")?.value ?? project.notes?.risks ?? ""
    };
    project.capsules.unshift({
      id: "capsule-safety-" + Date.now(),
      title: "Safety copy before restoring " + capsule.title,
      message: "Automatically preserved before restoring personal notes from an earlier time capsule.",
      createdAt: new Date().toISOString(),
      commit: project.commits?.[0]?.sha || "",
      branch: project.branch || "",
      metrics: { trackedCommits: project.commits?.length || 0, observedFiles: project.files?.length || 0, continuityScore: null },
      snapshot: { branch: project.branch || "", language: project.language || "", stars: project.stars || 0,
        forks: project.forks || 0, openIssues: project.openIssues || 0, archived: !!project.archived,
        trackedCommits: project.commits?.length || 0, observedFiles: project.files?.length || 0, continuityScore: null,
        syncedAt: project.syncedAt || "" },
      notes: currentNotes
    });
    project.notes = { vision: capsule.notes?.vision || "", decisions: capsule.notes?.decisions || "",
      next: capsule.notes?.next || "", risks: capsule.notes?.risks || "" };
    localStorage.setItem(KEY, JSON.stringify(archive, null, 2));
    window.location.reload();
  } catch (error) {
    window.alert(error.message || "Could not restore this time capsule.");
  }
});
const observer = new MutationObserver(() => {
  try { mountEvolution(); } catch { /* wait until the vault view has finished rendering */ }
});
observer.observe($("main"), { childList: true, subtree: true });
try { mountEvolution(); } catch { /* the main workspace may still be initializing */ }
window.addEventListener("hashchange", () => {
  if (location.hash === "#vault") setTimeout(() => { try { mountEvolution(); } catch {} }, 0);
});
