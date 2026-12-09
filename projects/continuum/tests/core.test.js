import test from "node:test";
import assert from "node:assert/strict";
import {
  parseRepository, normalizeGitHub, analyzeProject, activityDays,
  createCapsule, createArchive, importArchive, makeHandover, folderOverview
} from "../src/core.js";
import { demoProject } from "../src/demo.js";

test("accepts public repository shorthand, URLs and .git suffix", () => {
  assert.equal(parseRepository("TRomeoPrince/CONTINUUM"), "TRomeoPrince/CONTINUUM");
  assert.equal(parseRepository("https://github.com/TRomeoPrince/CONTINUUM.git"), "TRomeoPrince/CONTINUUM");
  assert.equal(parseRepository("github.com/x/y/"), "x/y");
});
test("rejects traversal, extra path segments and unrelated URLs", () => {
  for (const invalid of ["../../etc/passwd", "https://evil.example/x/y", "a/b/c", "owner/", "", "a/.."]) {
    assert.throws(() => parseRepository(invalid));
  }
});
test("normalizes GitHub metadata without trusting arbitrary URLs", () => {
  const p = normalizeGitHub({
    full_name: "example/project", name: "project", default_branch: "main",
    description: "A test", language: "JS"
  }, [{ sha: "a".repeat(40), commit: { message: "feat: hello\nbody", author: { date: "2026-01-01" } } }],
  [{ type: "blob", path: "README.md", size: 1 }], { JavaScript: 25 });
  assert.equal(p.id, "example/project");
  assert.equal(p.commits[0].message, "feat: hello");
  assert.equal(p.url, "https://github.com/example/project");
  assert.equal(p.files.length, 1);
});
test("repository checks only claim detections found in files", () => {
  const project = demoProject();
  const found = analyzeProject(project);
  assert.equal(found.score, 100);
  assert.equal(found.detected, 6);
  assert.equal(analyzeProject({ files: [] }).score, null);
});
test("folder overview and activity buckets are deterministic in shape", () => {
  assert.ok(folderOverview(demoProject()).some(f => f.name === "src/"));
  const days = activityDays([demoProject()], 14);
  assert.equal(days.length, 14);
  assert.ok(days.every(d => Number.isInteger(d.count)));
});
test("capsules freeze project metrics and notes", () => {
  const project = demoProject();
  const capsule = createCapsule(project, "Launch", "A milestone");
  assert.equal(capsule.title, "Launch");
  assert.equal(capsule.metrics.observedFiles, project.files.length);
  assert.equal(capsule.snapshot.branch, project.branch);
  assert.equal(capsule.snapshot.observedFiles, project.files.length);
  assert.equal(capsule.snapshot.stars, project.stars);
  project.notes.vision = "Edited afterward";
  assert.notEqual(capsule.notes.vision, project.notes.vision);
});
test("handover includes truthfulness caveats and user's decisions", () => {
  const md = makeHandover(demoProject());
  assert.match(md, /Important decisions and context/);
  assert.match(md, /Public GitHub APIs are rate-limited/);
  assert.match(md, /not necessarily complete history/);
});
test("workspace archive round-trip preserves capsule content", () => {
  const archive = createArchive({ projects: [demoProject()] });
  const projects = importArchive(archive);
  assert.equal(projects.length, 1);
  assert.equal(projects[0].capsules[0].title, "The first promise");
  assert.equal(projects[0].notes.vision.includes("portable"), true);
});
test("legacy capsules without expanded snapshots remain importable", () => {
  const archive = JSON.parse(createArchive({ projects: [demoProject()] }));
  delete archive.projects[0].capsules[0].snapshot;
  const restored = importArchive(JSON.stringify(archive));
  assert.equal(restored[0].capsules[0].snapshot, null);
  assert.equal(restored[0].capsules[0].title, "The first promise");
});
test("archive validation rejects unknown formats and duplicate project ids", () => {
  assert.throws(() => importArchive("{}"));
  const duplicate = { format: "continuum-workspace", version: 1, projects: [demoProject(), demoProject()] };
  assert.throws(() => importArchive(JSON.stringify(duplicate)), /duplicate/i);
});
